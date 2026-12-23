import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { importAll } from "../core/igdb/import.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { createSteamClient } from "../core/steam/client.ts";
import { growthPerDay, waitInDays } from "../core/steam/pace.ts";
import { isDueApp, steamApps, type SteamSyncOptions, syncSteamReviews } from "../core/steam/sync.ts";
import { madeUpAppId, madeUpSteamTotals } from "../made-up/catalog.ts";
import { startFakeSteam } from "../made-up/fake-steam.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { fastClock, world } from "./support/world.ts";

const sql = await testDatabase();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = new Date("2026-12-23T00:00:00Z");

describe("how long an answer stays good", () => {
  /** In hours, for a game that came out so many days ago. */
  const wait = async (known: number, age: number | null, growth: number | null = null) => {
    const released = age === null ? null : new Date(NOW.getTime() - age * DAY).toISOString().slice(0, 10);
    const [row] = await sql<{ days: number }[]>`
      select ${waitInDays(sql, { known: sql`${known}::int`, growth: sql`${growth}::real`, released: sql`${released}::date`, now: NOW })} as days`;
    return Math.round(row!.days * 24 * 10) / 10;
  };

  test.each([
    // Known, days since the release, share per day, hours.
    ["a hit on its first day", 500, 0, null, 1],
    ["a hit from last week", 500, 7, null, 11.2],
    ["a hit from last month", 500, 30, null, 48],
    ["a classic from 2009", 500, 6200, null, 72],
    ["a classic that is on sale and grows by 4 % a day", 500, 6200, 0.04, 12],
    ["a hit that was measured and hardly grows", 500, 7, 0.0001, 11.2],
    ["a known game from last week", 20, 7, null, 11.2],
    ["a known game from 2009", 20, 6200, 0.00001, 14 * 24],
    ["a hardly known game from last week", 0, 7, null, 24],
    ["a hardly known game from 2009", 0, 6200, null, 45 * 24],
    ["one without a date", 0, null, null, 45 * 24],
    ["one that isn't out yet", 200, -30, null, 72],
  ])("%s", async (_, known, age, growth, hours) => {
    expect(await wait(known, age, growth)).toBeCloseTo(hours, 1);
  });

  test("growth is a share per day, and two answers within half an hour tell nothing", () => {
    const at = (hours: number) => new Date(NOW.getTime() + hours * HOUR);
    expect(growthPerDay({ votes: 950, at: at(0) }, 1950, at(48))).toBe(0.25);
    expect(growthPerDay({ votes: 1000, at: at(0) }, 900, at(24))).toBe(0);
    // One more review of a game with three is no reason to ask every hour.
    expect(growthPerDay({ votes: 3, at: at(0) }, 4, at(24))).toBeLessThan(0.02);
    expect(growthPerDay({ votes: 10, at: at(0) }, 20, at(0.25))).toBeNull();
  });
});

describe("a run on Steam", () => {
  beforeEach(() => emptyDatabase(sql));

  async function setup() {
    const { options } = await world(sql);
    await importAll(options());
    await rebuildAll(sql);
    const totals = madeUpSteamTotals();
    const steam = await startFakeSteam(totals);
    onTestFinished(() => steam.close());
    let time = new Date("2026-12-02T00:00:00Z");
    const pass = (milliseconds: number) => void (time = new Date(time.getTime() + milliseconds));
    const sync = (more: Partial<SteamSyncOptions> = {}) =>
      syncSteamReviews({ sql, client: createSteamClient(steam), clock: fastClock, now: () => time, ...more });
    const current = async (igdbId: number) => (await sql`
      select o.vote_count from observations o join games g on g.id = o.game_id
      where g.igdb_id = ${igdbId} and o.source = 'steam' and o.ended_at is null`)[0]?.vote_count;
    /** Leaves only some games with a Steam app, so that a run asks about nothing else. */
    const only = (...ids: number[]) => sql`update external_ids set decision = 'rejected' where source = 'steam' and not external_id = any(${ids.map(madeUpAppId)})`;
    return { totals, steam, sync, pass, current, only, now: () => time };
  }

  test("asks a game that grows fast more often than one that stands still", async () => {
    const { totals, steam, sync, pass, only, now } = await setup();
    await only(22, 2);
    await sync();
    const [fast, still] = [madeUpAppId(22), madeUpAppId(2)];
    for (let day = 0; day < 3; day += 1) {
      pass(3 * DAY);
      const { positive, negative } = totals.get(fast)!;
      totals.set(fast, { positive: Math.round(positive * 1.5), negative });
      await sync();
    }
    const waits = await sql<{ app_id: string; wait: number }[]>`select app_id, wait from (${steamApps(sql, now())}) a order by wait`;
    expect(waits.map(({ app_id: app }) => app)).toEqual([fast, still]);
    expect(waits.map(({ wait }) => wait < 1)).toEqual([true, false]);
    steam.asked.length = 0;
    pass(DAY);
    await sync();
    expect(steam.asked).toEqual([fast]);
  });

  test("ends when its time is up, and the next run asks about the rest", async () => {
    const { steam, sync, pass, now } = await setup();
    steam.interfere = () => void pass(60_000);
    expect(await sync({ until: new Date(now().getTime() + 5 * 60_000) })).toMatchObject({ calls: 5, ended: "time is up" });
    steam.interfere = null;
    expect(await sync()).toMatchObject({ ended: "nothing left" });
    expect(new Set(steam.asked).size).toBe(17);
    expect(steam.asked).toHaveLength(17);
  });

  test("doubts that a game has lost most of its reviews, and believes it after a day", async () => {
    const { totals, sync, pass, current, only } = await setup();
    await only(22);
    await sync();
    const before = await current(22);
    totals.set(madeUpAppId(22), { positive: 40, negative: 2 });
    pass(4 * DAY);
    await sync();
    expect(await current(22)).toBe(before);
    expect(await sql`select result, error from steam_checks where app_id = ${madeUpAppId(22)}`).toEqual([
      { result: "error", error: `Steam knows 42 reviews and had ${before}` },
    ]);
    for (let hour = 0; hour < 32; hour += 1) {
      pass(HOUR);
      await sync();
    }
    expect(await current(22)).toBe(42);
    expect(await sql`select result, doubted_at from steam_checks where app_id = ${madeUpAppId(22)}`).toEqual([{ result: "reviews", doubted_at: null }]);
  });

  test("a doubted answer that was a slip is forgotten", async () => {
    const { totals, sync, pass, current, only } = await setup();
    await only(22);
    await sync();
    const right = totals.get(madeUpAppId(22))!;
    totals.set(madeUpAppId(22), { positive: 0, negative: 0 });
    pass(4 * DAY);
    await sync();
    totals.set(madeUpAppId(22), { positive: right.positive + 1, negative: right.negative });
    pass(HOUR);
    await sync();
    expect(await current(22)).toBe(right.positive + right.negative + 1);
    expect(await sql`select result, failures, doubted_at from steam_checks where app_id = ${madeUpAppId(22)}`).toEqual([{ result: "reviews", failures: 0, doubted_at: null }]);
  });

  test("stops when game after game has lost its reviews, unless a person says that it is so", async () => {
    const { totals, steam, sync, pass } = await setup();
    await sync();
    const before = await sql`select game_id, vote_count from observations where source = 'steam' and ended_at is null order by 1`;
    for (const app of totals.keys()) totals.set(app, { positive: 0, negative: 0 });
    pass(50 * DAY);
    steam.asked.length = 0;
    await expect(sync()).rejects.toThrow("of 5 known games in a row that most of their reviews are gone");
    expect(steam.asked).toHaveLength(5);
    expect(await sql`select game_id, vote_count from observations where source = 'steam' and ended_at is null order by 1`).toEqual(before);
    pass(HOUR);
    await sync({ trust: true });
    expect(await sql`select from observations where source = 'steam' and ended_at is null and vote_count > 0`).toHaveLength(0);
  });

  test("nothing is due right after a run", async () => {
    const { sync, now } = await setup();
    await sync();
    expect(await sql`select from (${steamApps(sql, now())}) a where ${isDueApp(sql, now())}`).toHaveLength(0);
  });
});
