import { beforeEach, describe, expect, test } from "vitest";
import { getGame } from "../core/catalog/game.ts";
import { IgdbOverloadError } from "../core/igdb/client.ts";
import { callTheRoll, importAll, importChanges } from "../core/igdb/import.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { madeUpAppId } from "../made-up/catalog.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { world } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

const LATER = new Date("2026-12-10T00:00:00Z");
const hidden = async () => (await sql<{ igdb_id: number }[]>`select igdb_id from games where removed_at is not null order by 1`).map((row) => row.igdb_id);

async function setup() {
  const made = await world(sql);
  await importAll(made.options());
  made.setTime(LATER);
  made.igdb.seen.requests.length = 0;
  return { ...made, gamesAsked: () => made.igdb.seen.requests.filter((request) => request.startsWith("games ")) };
}

describe("a roll call", () => {
  test("changes nothing when IGDB hasn't changed, and reads no game whole", async () => {
    const { options, gamesAsked } = await setup();
    expect(await callTheRoll(options())).toMatchObject({ state: "done", stored: 39, gone: 0 });
    expect(gamesAsked().some((request) => request.includes("summary"))).toBe(false);
    expect(await sql`select distinct observed_at < ${LATER} as old, confirmed_at from observations`).toEqual([{ old: true, confirmed_at: LATER }]);
  });

  test("brings ratings and followers that changed without a new change date, which an update doesn't see", async () => {
    const { options, tables } = await setup();
    Object.assign(tables.table("games").get(1)!, { rating: 91.5, rating_count: 1000, hypes: 77 });
    const player = () => sql`
      select raw_value, vote_count, hypes from observations o join games g on g.id = o.game_id
      where igdb_id = 1 and audience = 'players' and ended_at is null`;
    await importChanges(options());
    expect(await player()).toEqual([{ raw_value: 86.5, vote_count: 912, hypes: 40 }]);
    await callTheRoll(options());
    expect(await player()).toEqual([{ raw_value: 91.5, vote_count: 1000, hypes: 77 }]);
  });

  test("hides games that were deleted, and asks for each of them once more before", async () => {
    const { options, tables, gamesAsked } = await setup();
    tables.removeGame(35);
    tables.removeGame(37);
    expect(await callTheRoll(options())).toMatchObject({ gone: 2 });
    expect(await hidden()).toEqual([35, 37]);
    // And together with them one that has to be there.
    expect(gamesAsked().at(-1)).toMatch(/where id = \(35,37,\d+\)/);
  });

  test("a merged game goes, and its shop id counts for the one that it became", async () => {
    const { options, tables } = await setup();
    await rebuildAll(sql);
    // Only the list of the surviving game has changed, and no part carries a date.
    tables.table("games").delete(10);
    tables.table("external_games").get(10)!.game = 9;
    Object.assign(tables.table("games").get(9)!, { external_games: [9, 10], checksum: "another" });
    await callTheRoll(options());
    await rebuildAll(sql);
    expect(await hidden()).toEqual([10]);
    expect(await sql`
      select g.igdb_id from external_ids e join games g on g.id = e.game_id
      where e.source = 'steam' and e.external_id = ${madeUpAppId(10)} and e.decision = 'verified'`).toEqual([{ igdb_id: 9 }]);
    expect(await sql`select from catalog c join games g on g.id = c.game_id where g.igdb_id = 10`).toHaveLength(0);
  });

  test("the address of a merged game leads to the one that it became, also after another merger", async () => {
    const { options, tables } = await setup();
    const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
    const [company, invalid] = [{ entity_type: 2, report_type: 1 }, { entity_type: 1, report_type: 2 }];
    tables.put("entity_types", { id: 1, name: "Game" });
    tables.put("entity_types", { id: 2, name: "Company" });
    tables.put("report_types", { id: 1, name: "Duplicate" });
    tables.put("report_types", { id: 2, name: "Invalid" });
    tables.put("reports", { id: 1, entity_type: 1, report_type: 1, source_item_id: 10, target_item_id: 11 });
    tables.put("reports", { id: 2, entity_type: 1, report_type: 1, source_item_id: 11, target_item_id: 9 });
    tables.put("reports", { id: 3, ...company, source_item_id: 12, target_item_id: 9 });
    tables.put("reports", { id: 4, ...invalid, source_item_id: 13 });
    tables.put("reports", { id: 5, entity_type: 1, report_type: 1, source_item_id: 14, target_item_id: 9 });
    for (const gone of [10, 11, 12, 13]) tables.removeGame(gone);
    await callTheRoll(options({ trust: true }));
    await rebuildAll(sql);
    const into = { found: "merged", into: { id: await idOf(9) } };
    expect(await getGame(sql, await idOf(10))).toMatchObject(into);
    expect(await getGame(sql, await idOf(11))).toMatchObject(into);
    expect(await getGame(sql, await idOf(12))).toBeNull();
    expect(await getGame(sql, await idOf(13))).toBeNull();
    // Somebody reported it, and IGDB still has it.
    expect(await getGame(sql, await idOf(14))).toMatchObject({ found: "page" });
    await sql`update games set became_igdb_id = 10 where igdb_id = 11`;
    expect(await getGame(sql, await idOf(10))).toBeNull();
  });

  test("reads games whole that are new, have another checksum or are back", async () => {
    const { options, tables, setTime } = await setup();
    const back = tables.table("games").get(35)!;
    tables.removeGame(35);
    await callTheRoll(options());
    setTime(new Date("2026-12-12T00:00:00Z"));
    tables.table("games").set(35, back);
    Object.assign(tables.table("games").get(9)!, { name: "The Falconer's Last Debt", checksum: "another" });
    tables.table("games").set(700, { id: 700, name: "Written Without A Date", slug: "written-without-a-date", checksum: "new" });
    await callTheRoll(options());
    expect(await hidden()).toEqual([]);
    expect(await sql`select name from games where igdb_id in (9, 700) order by igdb_id`).toEqual([{ name: "The Falconer's Last Debt" }, { name: "Written Without A Date" }]);
  });

  test("a gap in an answer hides nothing", async () => {
    const { options, tables } = await setup();
    const games = tables.table("games");
    const missing = [7, 8, 9].map((id) => games.get(id)!);
    const { client } = options();
    // The first answer lacks three games, which are there when they are asked for by their ids.
    const query = client.query.bind(client);
    client.query = async <T>(endpoint: string, body: string) => {
      const rows = await query<T & { id: number }>(endpoint, body);
      return (body.includes("id >= 0 ") ? rows.filter((row) => !missing.some(({ id }) => id === row.id)) : rows) as T[];
    };
    expect(await callTheRoll(options({ client }))).toMatchObject({ gone: 0 });
    expect(await hidden()).toEqual([]);
  });

  test("doubts that a large part of the catalog is gone, and starts over the next time", async () => {
    const { options, tables, igdb } = await setup();
    const removed = [...tables.table("games").values()].slice(5, 20);
    for (const { id } of removed) tables.removeGame(id);
    await expect(callTheRoll(options())).rejects.toThrow("15 of 39 games are missing");
    expect(await hidden()).toEqual([]);
    expect(await sql`select state from imports order by id desc limit 1`).toEqual([{ state: "doubted" }]);

    for (const game of removed) tables.table("games").set(game.id, game);
    igdb.seen.requests.length = 0;
    expect(await callTheRoll(options())).toMatchObject({ importId: 3, state: "done", gone: 0 });
  });

  test("isn't taken for an import of changes", async () => {
    const { options, setTime, igdb } = await setup();
    await callTheRoll(options());
    setTime(new Date("2026-12-11T00:00:00Z"));
    igdb.seen.requests.length = 0;
    await importChanges(options());
    const since = new Date("2026-12-01T00:00:00Z").getTime() / 1000 - 3600;
    expect(igdb.seen.requests.find((request) => request.startsWith("games "))).toContain(`updated_at >= ${since}`);
  });
});

describe("an answer that looks broken", () => {
  test.each(["genres", "platforms", "release_dates", "cover", "summary", "name"])("without %s is not stored", async (field) => {
    const { options, tables } = await setup();
    // Enough games that have it, because the made-up catalog is small.
    for (const id of [9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 22]) {
      const part = 5000 + id;
      tables.put("covers", { id: part, game: id, image_id: `cover${id}`, width: 1, height: 1 });
      tables.put("release_dates", { id: part, game: id, human: "2020", y: 2020, date_format: 2 });
      tables.put("games", { ...tables.table("games").get(id)!, summary: "Words", cover: part, release_dates: [part] });
    }
    await importChanges(options());
    const before = await sql`select * from games order by id`;
    const parts = () => sql`select (select count(*)::int from releases) as releases, (select count(*)::int from observations where ended_at is null) as ratings`;
    const partsBefore = await parts();
    for (const game of tables.table("games").values()) tables.put("games", { ...game, [field]: undefined });
    await expect(importChanges(options())).rejects.toThrow(/IGDB sent \d+ of \d+ games without their/);
    await expect(importAll(options())).rejects.toThrow("This page was not stored.");
    expect(await sql`select * from games order by id`).toEqual(before);
    expect(await parts()).toEqual(partsBefore);
  });

  test("without ratings doesn't end them in a roll call", async () => {
    const { options, tables } = await setup();
    const current = async () => (await sql`select from observations where ended_at is null`).length;
    const before = await current();
    for (const game of tables.table("games").values()) {
      delete game.rating;
      delete game.aggregated_rating;
      delete game.rating_count;
      delete game.aggregated_rating_count;
    }
    await expect(callTheRoll(options())).rejects.toThrow("games without their ratings");
    expect(await current()).toBe(before);
    expect(await callTheRoll(options({ trust: true }))).toMatchObject({ state: "done" });
    expect(await current()).toBe(0);
  });

  test("with other games behind the same numbers is not stored", async () => {
    const { options, tables } = await setup();
    const names = await sql`select igdb_id, name from games order by 1`;
    for (const game of tables.table("games").values()) tables.put("games", { ...game, name: `Another ${game.id}`, slug: `another-${game.id}` });
    await expect(importChanges(options())).rejects.toThrow("IGDB's numbers may stand for other games now");
    expect(await sql`select igdb_id, name from games order by 1`).toEqual(names);
  });
});

describe("an update", () => {
  /** Dates of so many games change, so an update asks for each of these games by its id. */
  async function withChangedDates(ids: number[]) {
    const made = await setup();
    for (const id of ids) made.tables.put("release_dates", { id: 7000 + id, game: id, human: "2020", y: 2020, date_format: 2 });
    return made;
  }
  const byId = (body: string) => body.includes("where id = (");

  test("hides no game that one answer leaves out", async () => {
    const { options, igdb } = await withChangedDates([9, 10, 11]);
    const { client } = options();
    const query = client.query.bind(client);
    let left = 1;
    client.query = async <T>(endpoint: string, body: string) => (byId(body) && left-- > 0 ? [] : query<T>(endpoint, body));
    igdb.seen.requests.length = 0;
    expect(await importChanges(options({ client }))).toMatchObject({ gone: 0 });
    expect(await hidden()).toEqual([]);
    // They were asked for once more and stored, together with the first game, which had to be there.
    expect(await sql`select igdb_id from games where imported_at = ${LATER} order by 1`).toEqual([1, 9, 10, 11].map((id) => ({ igdb_id: id })));
  });

  async function splitRecheck(empty: number | null) {
    const { options, client } = await withChangedDates(Array.from({ length: 26 }, (_, i) => i + 2));
    // Enough games that the missing share alone raises no doubt.
    await sql`insert into games (igdb_id, name, slug, type_id, imported_at)
      select n, 'Another', 'another-' || n, 0, now() from generate_series(10000, 13000) n`;
    const query = client.query.bind(client);
    let asked = 0;
    client.query = async <T>(endpoint: string, body: string) => {
      if (!byId(body)) return query<T>(endpoint, body);
      asked += 1;
      if (asked === 2) throw new IgdbOverloadError();
      if (asked === 1 || asked === empty) return [];
      return query<T>(endpoint, body);
    };
    return importChanges(options());
  }

  test.each([3, 4])("each half of a recheck needs a known game (empty reply %s)", async (empty) => {
    await expect(splitRecheck(empty)).rejects.toThrow("IGDB sent 0");
    expect(await hidden()).toEqual([]);
  });

  test("a split recheck stores the known game just once", async () => {
    expect(await splitRecheck(null)).toMatchObject({ gone: 0, stored: 27 });
    expect(await hidden()).toEqual([]);
  });

  test("doubts an answer that lacks even a game that is surely there", async () => {
    const { options } = await withChangedDates([9, 10]);
    const { client } = options();
    const query = client.query.bind(client);
    client.query = async <T>(endpoint: string, body: string) => (byId(body) ? [] : query<T>(endpoint, body));
    await expect(importChanges(options({ client }))).rejects.toThrow("IGDB sent 0 of 3 games, and none of those that it knew a moment ago");
    expect(await hidden()).toEqual([]);
  });

  test("doubts that many games are gone at once", async () => {
    const ids = [9, 10, 11, 12, 13, 14, 15, 16];
    const { options, tables } = await withChangedDates(ids);
    for (const id of ids) tables.table("games").delete(id);
    await expect(importChanges(options())).rejects.toThrow("8 of 39 games are missing at IGDB");
    expect(await hidden()).toEqual([]);
  });

  test("asks IGDB for more games while no transaction is open", async () => {
    const { options, igdb } = await withChangedDates([9, 10, 11]);
    let open: number | null = null;
    const looked: Promise<void>[] = [];
    igdb.interfere = (endpoint, body) => {
      if (endpoint === "games" && byId(body)) {
        looked.push(sql`select from pg_stat_activity where datname = current_database() and state like 'idle in transaction%'`.then((rows) => void (open = rows.length)));
      }
      return undefined;
    };
    const { client } = options();
    const query = client.query.bind(client);
    client.query = async <T>(endpoint: string, body: string) => {
      const rows = await query<T>(endpoint, body);
      await Promise.all(looked);
      return rows;
    };
    await importChanges(options({ client }));
    expect(open).toBe(0);
  });
});

test("a shop that gets another name at IGDB stays the same one", async () => {
  const { options, tables } = await setup();
  await rebuildAll(sql);
  const ids = () => sql`select g.igdb_id, e.source, e.external_id, e.decision from external_ids e join games g on g.id = e.game_id order by 1, 2, 3`;
  const before = await ids();
  expect(before.filter(({ source, decision }) => source === "steam" && decision === "verified").length).toBeGreaterThan(10);
  tables.put("external_game_sources", { id: 1, name: "Steam Store" });
  await importAll(options());
  await rebuildAll(sql);
  expect(await ids()).toEqual(before);
  expect(await sql`select name, slug from terms where kind = 'external-source' and id = 1`).toEqual([{ name: "Steam Store", slug: "steam" }]);
});

test("a shop that becomes a source of ours goes by the source's id, whatever IGDB calls it", async () => {
  const { options } = await setup();
  const ids = () => sql`select game_id, source, external_id from external_ids order by 1, 2, 3`;
  const before = await ids();
  // As it was stored while it was a shop like any other.
  await sql`update external_ids set source = 'steam powered' where source = 'steam'`;
  await sql`update terms set slug = 'steam powered' where kind = 'external-source' and id = 1`;
  await importAll(options());
  expect(await ids()).toEqual(before);
});

test("the roll call checks our last game even when IGDB's last window has gone", async () => {
  const { options, gamesAsked, tables } = await setup();
  tables.removeGame(1203);
  expect(await callTheRoll(options())).toMatchObject({ gone: 1 });
  expect(gamesAsked().at(-1)).toMatch(/where id = \(1203,\d+\)/);
  expect(await hidden()).toEqual([1203]);
});

test.each(["rating", "aggregated_rating"])("a page missing only %s keeps the votes of both sides", async (field) => {
  const { options, tables } = await setup();
  const games = tables.table("games");
  for (const game of games.values()) Object.assign(game, { rating: 70, rating_count: 100, aggregated_rating: 80, aggregated_rating_count: 5 });
  await callTheRoll(options());
  const current = () => sql`select * from observations where ended_at is null order by id`;
  const before = await current();
  for (const game of games.values()) {
    delete game[field];
    delete game[`${field}_count`];
  }
  await expect(callTheRoll(options())).rejects.toThrow("games without their ratings");
  await expect(importAll(options())).rejects.toThrow("games without their ratings");
  expect(await current()).toEqual(before);
});

const ratingsOf = (id: number) => sql`
  select audience, raw_value, vote_count, confirmed_at from observations
  where subject = ${String(id)} and source = 'igdb' and ended_at is null order by audience`;

for (const [kind, read] of [["a full import", importAll], ["an update", importChanges], ["a roll call", callTheRoll]] as const) {
  test(`${kind} stores games with zero votes without counting the rating`, async () => {
    const { options, tables, logged } = await setup();
    const games = tables.table("games");
    const put = (id: number, fields: Record<string, number>) =>
      tables.put("games", { ...games.get(id)!, ...fields, hypes: 123 });
    put(1, { rating: 70, rating_count: 0 });
    put(2, { aggregated_rating: 50, aggregated_rating_count: 0 });
    put(3, { aggregated_rating: 0, aggregated_rating_count: 0 });
    expect(await read(options())).toMatchObject({ state: "done" });
    expect(await sql`select from games where igdb_id in (1, 2, 3) and hypes = 123`).toHaveLength(3);
    expect(await ratingsOf(1)).toEqual([{ audience: "critics", raw_value: 84.2, vote_count: 31, confirmed_at: LATER }]);
    expect(await sql`select from observations where source = 'igdb' and subject in ('2', '3') and audience = 'critics' and ended_at is null`).toEqual([]);
    expect(logged.join("\n")).not.toContain("inconsistent ratings");
  });

  test(`${kind} keeps only the inconsistent side and counts each game once`, async () => {
    const { options, tables, logged } = await setup();
    const games = tables.table("games");
    const before = await ratingsOf(1);
    tables.put("games", { ...games.get(1)!, rating: undefined, aggregated_rating: 74 });
    tables.put("games", { ...games.get(2)!, aggregated_rating: 75, aggregated_rating_count: undefined, rating: 101, rating_count: 5 });
    const second = await ratingsOf(2);
    tables.put("games", { ...games.get(3)!, rating: 0, rating_count: 10 });
    const sixth = await ratingsOf(6);
    tables.put("games", { ...games.get(6)!, aggregated_rating_count: 2_147_483_648, rating: 88 });
    expect(await read(options())).toMatchObject({ state: "done" });
    expect(await ratingsOf(1)).toEqual([{ audience: "critics", raw_value: 74, vote_count: 31, confirmed_at: LATER }, before[1]]);
    expect(await ratingsOf(2)).toEqual(second);
    expect(await ratingsOf(3)).toContainEqual({ audience: "players", raw_value: 0, vote_count: 10, confirmed_at: LATER });
    expect(await ratingsOf(6)).toEqual([sixth[0], { audience: "players", raw_value: 88, vote_count: 41, confirmed_at: LATER }]);
    expect(logged.filter((line) => line.includes("inconsistent ratings"))).toEqual([
      "IGDB games with inconsistent ratings: 3. Kept the last values for those sides.",
    ]);
  });
}

test("a whole page of counts without ratings still raises a doubt", async () => {
  const { options, tables } = await setup();
  const games = tables.table("games");
  for (const game of games.values()) Object.assign(game, { rating: 70, rating_count: 100 });
  await callTheRoll(options());
  const before = await ratingsOf(1);
  for (const game of games.values()) delete game.rating;
  await expect(callTheRoll(options())).rejects.toThrow("games without their ratings from players");
  expect(await ratingsOf(1)).toEqual(before);
});
