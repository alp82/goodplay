import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { importAll, importChanges } from "../core/igdb/import.ts";
import { decideSteamMatch } from "../core/matching/rebuild.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { DAILY_CALLS } from "../core/steam/calls.ts";
import { createSteamClient } from "../core/steam/client.ts";
import { readExtras } from "../core/steam/extras.ts";
import { type SteamSyncOptions, syncSteamReviews } from "../core/steam/sync.ts";
import { madeUpAppId, madeUpSteamTotals } from "../made-up/catalog.ts";
import { startFakeSteam } from "../made-up/fake-steam.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { fastClock, world } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

const DAY = 24 * 60 * 60 * 1000;

async function setup() {
  const imported = await world(sql);
  await importAll(imported.options());
  await rebuildAll(sql);
  const totals = madeUpSteamTotals();
  const steam = await startFakeSteam(totals);
  onTestFinished(() => steam.close());
  let time = new Date("2026-12-02T00:00:00Z");
  const sync = (more: Partial<SteamSyncOptions> = {}) =>
    syncSteamReviews({ sql, client: createSteamClient(steam), clock: fastClock, now: () => time, ...more });
  return {
    ...imported, steam, totals, sync,
    passDays(days: number) {
      time = new Date(time.getTime() + days * DAY);
    },
  };
}

const scoreOf = async (igdbId: number) =>
  (await sql`
    select c.score_state, c.combined, c.players, c.player_votes from catalog c join games g on g.id = c.game_id
    where g.igdb_id = ${igdbId}`)[0];

test("stores the totals with their filters, and nothing about the review or its author", async () => {
  const { sync, totals } = await setup();
  expect(await sync()).toMatchObject({ ended: "nothing left", stored: 17 });
  const [row] = await sql`
    select o.* from observations o join games g on g.id = o.game_id where g.igdb_id = 22 and source = 'steam'`;
  const { positive, negative } = totals.get(madeUpAppId(22))!;
  expect(row).toMatchObject({
    audience: "players", subject: madeUpAppId(22), measure: "positive-share",
    raw_value: positive, scale_max: positive + negative, vote_count: positive + negative,
    url: `https://store.steampowered.com/app/${madeUpAppId(22)}/`,
    details: { label: "Made-up label", filters: { languages: "all", purchases: "all", offTopicReviews: "left out" } },
  });
  const everything = JSON.stringify([await sql`select * from observations`, await sql`select * from steam_checks`]);
  expect(everything).not.toContain("PRIVATE");
  expect(everything).not.toContain("7656119");
});

test("asks about the best known games first, and changes their score at once", async () => {
  const { sync, steam } = await setup();
  const before = await scoreOf(22);
  expect(await sync({ limit: 3 })).toMatchObject({ calls: 3, ended: "limit reached" });
  expect(steam.asked).toEqual([22, 2, 24].map(madeUpAppId));
  const after = await scoreOf(22);
  expect(after!.player_votes).toBeGreaterThan(before!.player_votes);
  expect(after!.combined).not.toBe(before!.combined);
});

test("counts the calls of earlier runs toward Steam's daily limit", async () => {
  const { sync, steam, passDays } = await setup();
  await sql`
    insert into steam_calls (hour, calls) values ('2026-12-01T20:00:00Z', ${DAILY_CALLS - 2})`;
  expect(await sync()).toMatchObject({ calls: 2, ended: "limit reached" });
  expect(await sync()).toMatchObject({ calls: 0, ended: "limit reached" });
  passDays(2);
  expect(await sync()).toMatchObject({ ended: "nothing left" });
  expect(steam.asked).toHaveLength(17);
});

test("goes on where it stopped, and doesn't ask twice", async () => {
  const { sync, steam } = await setup();
  await sync({ limit: 5 });
  const stop = new AbortController();
  steam.interfere = () => {
    if (steam.asked.length === 9) stop.abort();
    return undefined;
  };
  expect(await sync({ signal: stop.signal })).toMatchObject({ calls: 4, ended: "stopped" });
  await sync();
  expect(new Set(steam.asked).size).toBe(steam.asked.length);
  expect(await sync()).toEqual({ calls: 0, stored: 0, ended: "nothing left" });
});

test("asks again once the totals are old", async () => {
  const { sync, steam, passDays, totals } = await setup();
  await sync();
  totals.set(madeUpAppId(9), { positive: 5000, negative: 100 });
  passDays(50);
  steam.asked.length = 0;
  await sync();
  expect(steam.asked).toHaveLength(17);
  const history = await sql`
    select vote_count, ended_reason from observations o join games g on g.id = o.game_id
    where g.igdb_id = 9 and source = 'steam' order by o.id`;
  expect(history).toHaveLength(2);
  expect(history[0]!.ended_reason).toBe("changed");
  expect(history[1]).toMatchObject({ vote_count: 5100, ended_reason: null });
});

test("short runs get further each time, and old totals wait until the known games were all asked about", async () => {
  const { sync, steam, passDays } = await setup();
  for (let run = 0; run < 3; run += 1) {
    await sync({ limit: 5 });
    passDays(8);
  }
  expect(new Set(steam.asked).size).toBe(15);
  // One known game is left. The best known ones follow, and the game that nobody knows goes on waiting.
  await sync({ limit: 5 });
  expect(steam.asked.slice(16)).toEqual(steam.asked.slice(0, 4));
});

test("an app whose call failed goes before the next new one", async () => {
  const { sync, steam, passDays } = await setup();
  steam.interfere = () => ({ status: 500, headers: {} });
  await sync({ limit: 1 });
  steam.interfere = null;
  await sync({ limit: 1 });
  passDays(1);
  await sync({ limit: 2 });
  expect(steam.asked).toEqual([22, 2, 22, 24].map(madeUpAppId));
});

test("leaves totals alone for as long as it is told to", async () => {
  const { sync, steam, passDays } = await setup();
  await sync();
  passDays(50);
  await sync({ maxAgeDays: 60 });
  expect(steam.asked).toHaveLength(17);
  await sync();
  expect(steam.asked).toHaveLength(34);
});

describe("lately and on the Steam Deck", () => {
  const extrasOf = async (igdbId: number) => {
    const [game] = await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`;
    return readExtras(sql, game!.id);
  };
  const app = madeUpAppId(22);

  test("asks once a week about games with 200 reviews, and leaves their score alone", async () => {
    const { sync, steam, totals, passDays } = await setup();
    await sync();
    const enough = [...totals].filter(([, { positive, negative }]) => positive + negative >= 200).map(([appId]) => appId);
    expect(steam.askedParts.toSorted()).toEqual(enough.flatMap((appId) => [`deck ${appId}`, `recent ${appId}`]).toSorted());
    expect(steam.askedParts.slice(0, 2)).toEqual([`recent ${app}`, `deck ${app}`]);
    const [row] = await sql`select * from steam_extras where app_id = ${app}`;
    const { recent, deck } = totals.get(app)!;
    expect(row).toMatchObject({
      recent_positive: recent!.positive, recent_votes: recent!.positive + recent!.negative,
      deck_positive: deck!.positive, deck_votes: deck!.positive + deck!.negative,
    });
    const score = await scoreOf(22);
    totals.set(app, { ...totals.get(app)!, recent: { positive: 0, negative: 300 } });
    steam.askedParts.length = 0;
    passDays(6);
    await sync();
    expect(steam.askedParts).toEqual([]);
    passDays(1);
    await sync();
    expect(steam.askedParts).toHaveLength(enough.length * 2);
    expect(await sql`select recent_positive, recent_votes from steam_extras where app_id = ${app}`).toEqual([{ recent_positive: 0, recent_votes: 300 }]);
    expect(await scoreOf(22)).toEqual(score);
  });

  test("doesn't take all reviews for a part of them, which is what Steam sends when it ignores the question", async () => {
    const { sync, totals } = await setup();
    const { positive, negative, deck } = totals.get(app)!;
    totals.set(app, { positive, negative, deck, recent: { positive, negative } });
    await sync();
    expect(await sql`select recent_positive, recent_votes, deck_votes from steam_extras where app_id = ${app}`).toEqual([
      { recent_positive: null, recent_votes: null, deck_votes: deck!.positive + deck!.negative },
    ]);
  });

  test("an error keeps the last answer, and ends no run by itself", async () => {
    const { sync, steam, passDays } = await setup();
    await sync();
    const before = await sql`select * from steam_extras where app_id = ${app}`;
    passDays(8);
    let asked = 0;
    steam.interfere = (appId) => (appId === app && ++asked > 1 ? { status: 500 } : undefined);
    expect(await sync()).toMatchObject({ ended: "nothing left" });
    expect(await sql`select * from steam_extras where app_id = ${app}`).toEqual(before);
    steam.interfere = null;
    steam.askedParts.length = 0;
    await sync();
    expect(steam.askedParts).toEqual([`recent ${app}`, `deck ${app}`]);
  });

  test("shows a part with ten reviews or more, for a month", async () => {
    const { sync } = await setup();
    await sync();
    const say = (recent: number, deck: number, daysAgo: number) => sql`
      update steam_extras set recent_positive = 7, recent_votes = ${recent}, deck_positive = 9, deck_votes = ${deck}, asked_at = now() - ${daysAgo}::int * interval '1 day'
      where app_id = ${app}`;
    await say(10, 9, 29);
    expect(await extrasOf(22)).toEqual({ recent: { positive: 7, votes: 10 }, deck: null });
    await say(9, 10, 29);
    expect(await extrasOf(22)).toEqual({ recent: null, deck: { positive: 9, votes: 10 } });
    await say(10, 10, 31);
    expect(await extrasOf(22)).toEqual({ recent: null, deck: null });
  });
});

describe("when Steam refuses", () => {
  test("waits after 429 and asks for the same app again", async () => {
    const { sync, steam } = await setup();
    let refusals = 2;
    steam.interfere = () => (refusals-- > 0 ? { status: 429, headers: { "retry-after": "45" } } : undefined);
    const log: string[] = [];
    expect(await sync({ limit: 4, log: (message) => log.push(message) })).toMatchObject({ calls: 4, stored: 2 });
    expect(steam.asked.slice(0, 3)).toEqual([22, 22, 22].map(madeUpAppId));
    expect(log).toEqual(["Steam asks us to slow down. Waiting 45 s.", "Steam asks us to slow down. Waiting 60 s."]);
  });

  test("gives up after six refusals in a row, without losing its place", async () => {
    const { sync, steam } = await setup();
    steam.interfere = () => ({ status: 429, headers: {} });
    let elapsed = 0;
    const clock = {
      now: () => elapsed,
      sleep: async (milliseconds: number) => {
        elapsed += milliseconds;
      },
    };
    expect(await sync({ clock })).toMatchObject({ calls: 6, stored: 0, ended: "refused by Steam" });
    // Half a minute at first, then twice as long each time.
    expect(elapsed).toBe((30 + 60 + 120 + 240 + 480) * 1000);
    steam.interfere = null;
    expect(await sync({ limit: 1 })).toMatchObject({ stored: 1 });
  });

  test("an outage doesn't wipe the totals we have", async () => {
    const { sync, steam, passDays } = await setup();
    await sync();
    passDays(8);
    steam.interfere = () => ({ status: 503 });
    // It ends early, or the best known games would all be put off.
    expect(await sync()).toMatchObject({ calls: 10, stored: 0, ended: "too many errors" });
    expect(await sql`select from observations where source = 'steam' and ended_at is null`).toHaveLength(17);
    expect(await sql`select distinct error from steam_checks where result = 'error'`).toEqual([
      { error: "Steam answered with status 503" },
    ]);
  });

  test("an empty answer without Steam's code for an unknown app is an error", async () => {
    const { sync, steam, passDays } = await setup();
    await sync();
    passDays(8);
    steam.interfere = (appId) => (appId === madeUpAppId(9) ? { status: 200, headers: { "x-eresult": "2" } } : undefined);
    await sync();
    expect(await sql`select result, error from steam_checks where app_id = ${madeUpAppId(9)}`).toEqual([
      { result: "error", error: "Steam sent no totals, with result code 2" },
    ]);
    expect(await sql`select from observations where source = 'steam' and ended_at is null`).toHaveLength(17);
  });

  test("two runs can't work at once", async () => {
    const { sync } = await setup();
    const results = await Promise.allSettled([sync(), sync()]);
    expect(results.map((result) => result.status).toSorted()).toEqual(["fulfilled", "rejected"]);
  });
});

test("an app without reviews and an unknown app leave no observation", async () => {
  const { sync, totals } = await setup();
  totals.set(madeUpAppId(1), { positive: 0, negative: 0 });
  totals.delete(madeUpAppId(2));
  await sync();
  expect(await sql`select result from steam_checks where app_id in ${sql([madeUpAppId(1), madeUpAppId(2)])} order by app_id`).toEqual([
    { result: "no-reviews" }, { result: "unknown-app" },
  ]);
  expect(await sql`
    select from observations o join games g on g.id = o.game_id where source = 'steam' and g.igdb_id in (1, 2)`).toHaveLength(0);
});

test("a match that turns out wrong takes its totals out of the score, also after the next import", async () => {
  const { sync, options, setTime } = await setup();
  await sync();
  const [game] = await sql<{ id: number }[]>`select id from games where igdb_id = 25`;
  await sql.begin((tx) =>
    decideSteamMatch(tx, {
      appId: madeUpAppId(25), gameId: game!.id, decision: "rejected", reason: "Another game", at: new Date("2026-12-05"),
    }),
  );
  setTime(new Date("2026-12-06T00:00:00Z"));
  await importChanges(options());
  await importAll(options());
  await rebuildAll(sql);
  expect(await sql`select decision, decided_by from external_ids where game_id = ${game!.id}`).toEqual([
    { decision: "rejected", decided_by: "person" },
  ]);
  expect(await sql`select ended_reason from observations where game_id = ${game!.id} and source = 'steam'`).toEqual([
    { ended_reason: "the Steam app is not this game" },
  ]);
  expect((await scoreOf(25))!.player_votes).toBe(28);
});

test("a match that is rejected while Steam is asked gets no totals", async () => {
  const { sync, steam } = await setup();
  const [game] = await sql<{ id: number }[]>`select id from games where igdb_id = 22`;
  const client = createSteamClient(steam);
  await sync({
    client: {
      ...client,
      async reviewTotals(appId) {
        const answer = await client.reviewTotals(appId);
        if (appId === madeUpAppId(22)) {
          await sql.begin((tx) =>
            decideSteamMatch(tx, { appId, gameId: game!.id, decision: "rejected", reason: "Wrong game", at: new Date() }),
          );
        }
        return answer;
      },
    },
  });
  expect(steam.asked).toContain(madeUpAppId(22));
  expect(await sql`select from observations where source = 'steam' and game_id = ${game!.id}`).toHaveLength(0);
});

test("an app that moves to another game brings its totals along", async () => {
  const { sync, steam, passDays } = await setup();
  await sync();
  passDays(1);
  const [from, to] = await sql<{ id: number }[]>`select id from games where igdb_id in (22, 26) order by igdb_id`;
  await sql.begin(async (tx) => {
    await tx`delete from external_ids where game_id = ${from!.id} and source = 'steam'`;
    await tx`
      insert into external_ids (game_id, source, external_id, url)
      values (${to!.id}, 'steam', ${madeUpAppId(22)}, ${`https://store.steampowered.com/app/${madeUpAppId(22)}`})`;
  });
  await rebuildAll(sql);
  steam.asked.length = 0;
  await sync();
  expect(steam.asked).toEqual([madeUpAppId(22)]);
  expect(await sql`select game_id from observations where subject = ${madeUpAppId(22)} and ended_at is null`).toEqual([
    { game_id: to!.id },
  ]);
});

test("a person's decision holds again when the game returns to IGDB", async () => {
  await setup();
  const appId = madeUpAppId(22);
  const [game, other] = await sql<{ id: number }[]>`select id from games where igdb_id in (22, 26) order by igdb_id`;
  const decide = (gameId: number) =>
    sql.begin((tx) => decideSteamMatch(tx, { appId, gameId, decision: "verified", reason: "Same game", at: new Date() }));
  const remove = async (removed: boolean) => {
    await sql`update games set removed_at = ${removed ? new Date() : null} where id = ${game!.id}`;
    await rebuildAll(sql);
  };
  const decisions = () => sql`
    select g.igdb_id, e.decision, e.decided_by from external_ids e join games g on g.id = e.game_id
    where e.external_id = ${appId} order by g.igdb_id`;

  await decide(game!.id);
  await remove(true);
  expect(await decisions()).toEqual([{ igdb_id: 22, decision: "candidate", decided_by: "person" }]);
  await remove(false);
  expect(await decisions()).toEqual([{ igdb_id: 22, decision: "verified", decided_by: "person" }]);

  // A later decision for another game wins, also after the first one returns.
  await remove(true);
  await decide(other!.id);
  await remove(false);
  expect(await decisions()).toEqual([
    { igdb_id: 22, decision: "rejected", decided_by: "rule" }, { igdb_id: 26, decision: "verified", decided_by: "person" },
  ]);
});

test("a game that is gone from IGDB gives its app to the game it was merged into", async () => {
  await setup();
  await sql.begin(async (tx) => {
    await tx`update games set removed_at = now() where igdb_id = 22`;
    await tx`
      insert into external_ids (game_id, source, external_id, url)
      select id, 'steam', ${madeUpAppId(22)}, ${`https://store.steampowered.com/app/${madeUpAppId(22)}`} from games where igdb_id = 26`;
  });
  await rebuildAll(sql);
  expect(
    await sql`
      select g.igdb_id, e.decision from external_ids e join games g on g.id = e.game_id
      where e.external_id = ${madeUpAppId(22)} order by g.igdb_id`,
  ).toEqual([{ igdb_id: 22, decision: "candidate" }, { igdb_id: 26, decision: "verified" }]);
});

test("Steam may leave out a zero, but inconsistent totals leave the last score alone", async () => {
  const { sync, totals, steam, passDays } = await setup();
  const app = madeUpAppId(22);
  totals.set(app, { positive: 80, negative: 20 });
  await sync();
  const before = await scoreOf(22);
  passDays(46);
  totals.set(app, { positive: 80, negative: 0, reportedTotal: 100 });
  const lines: string[] = [];
  expect(await sync({ log: (line) => lines.push(line) })).toMatchObject({ ended: "nothing left", stored: 16 });
  expect(lines).toContain(`Steam app ${app}: Steam's review counts don't add up`);
  expect(await sql`select result from steam_checks where app_id = ${app}`).toEqual([{ result: "error" }]);
  expect(await scoreOf(22)).toEqual(before);
  const client = createSteamClient(steam);
  totals.set(app, { positive: 80, negative: 10, reportedTotal: 100 });
  expect(await client.reviewTotals(app)).toMatchObject({ kind: "error" });
  totals.set(app, { positive: 80, negative: 0 });
  expect(await client.reviewTotals(app)).toMatchObject({ kind: "totals", positive: 80, negative: 0 });
});

test("one Steam total too large to store leaves room for the next game", async () => {
  const { sync, totals } = await setup();
  totals.set(madeUpAppId(22), { positive: 2_147_483_647, negative: 1 });
  expect(await sync()).toMatchObject({ ended: "nothing left", stored: 16 });
  expect(await sql`select result from steam_checks where app_id = ${madeUpAppId(22)}`).toEqual([{ result: "error" }]);
});
