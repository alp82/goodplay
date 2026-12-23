import { afterEach, expect, test, vi } from "vitest";
import { lookForNew, readFeel } from "../core/feel/memory.ts";
import { madeUpDatabase } from "./support/database.ts";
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
