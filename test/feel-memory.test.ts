import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { connect } from "../core/db/client.ts";
import { lookForNew, readFeel } from "../core/feel/memory.ts";
import { addressOfSite, madeUpDatabase } from "./support/database.ts";
import { FEEL_DEFINITION, JUDGED, writeFeel } from "./support/feel.ts";

afterEach(() => vi.restoreAllMocks());

const some = (igdbIds: number[]) => Object.fromEntries(igdbIds.map((igdb) => [igdb, JUDGED[igdb]!]));

test("a new fingerprint shows up by itself after a minute, and nobody waits for it", async () => {
  const sql = await madeUpDatabase();
  const [last, ...first] = Object.keys(JUDGED).map(Number).toReversed();
  await writeFeel(sql, some(first));
  const [{ id }] = await sql<[{ id: number }]>`select id from games where igdb_id = ${last!}`;
  let now = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const has = async () => (await readFeel(sql))!.prints.row.has(id);
  expect(await has()).toBe(false);

  await writeFeel(sql, some([last!]));
  now += 59_000;
  expect(await has()).toBe(false);
  now += 2_000;
  // Whoever asks first still gets the older ones at once.
  expect(await has()).toBe(false);
  await vi.waitFor(async () => expect(await has()).toBe(true), { timeout: 10_000 });
});

test("a new list of traits takes over when it has half as many fingerprints as the one before", async () => {
  const sql = await madeUpDatabase();
  const [before] = await sql<[{ version: string; games: number }]>`select version, count(*)::int as games from fingerprints group by version`;
  const versionInUse = async () => {
    await lookForNew(sql);
    return (await readFeel(sql))!.prints.list.version;
  };
  const games = Object.keys(JUDGED).map(Number);
  const half = Math.ceil(before.games / 2);
  await writeFeel(sql, {});
  expect(await versionInUse()).toBe(before.version);
  await writeFeel(sql, some(games.slice(0, half - 1)));
  expect(await versionInUse()).toBe(before.version);
  await writeFeel(sql, some(games.slice(0, half)));
  expect(await versionInUse()).toBe(FEEL_DEFINITION.version);
});

test("when they can't be read at first, that isn't taken for a catalog without any", async () => {
  const sql = await madeUpDatabase();
  const site = connect(await addressOfSite(sql), { max: 1, patience: { query: 5_000, lock: 50, reach: 3 } });
  onTestFinished(() => site.end());
  await sql.begin(async (tx) => {
    await tx`lock table fingerprint_lists in access exclusive mode`;
    for (const visitor of ["the first", "the next"]) await expect(readFeel(site), visitor).rejects.toMatchObject({ code: "55P03" });
  });
  expect((await readFeel(site))?.prints.size).toBeGreaterThan(0);
});
