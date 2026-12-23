import { afterEach, expect, test, vi } from "vitest";
import { readFeel } from "../core/feel/memory.ts";
import { madeUpDatabase } from "./support/database.ts";
import { JUDGED, writeFeel } from "./support/feel.ts";

const sql = await madeUpDatabase();
afterEach(() => vi.restoreAllMocks());

test("a new fingerprint shows up by itself after ten seconds, and nobody waits for it", async () => {
  const [last, ...first] = Object.keys(JUDGED).map(Number).toReversed();
  await writeFeel(sql, Object.fromEntries(first.map((igdb) => [igdb, JUDGED[igdb]!])));
  const [{ id }] = await sql<[{ id: number }]>`select id from games where igdb_id = ${last!}`;
  let now = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const has = async () => (await readFeel(sql))!.prints.row.has(id);
  expect(await has()).toBe(false);

  await writeFeel(sql, { [last!]: JUDGED[last!]! });
  now += 9_000;
  expect(await has()).toBe(false);
  now += 2_000;
  // Whoever asks first still gets the older ones at once.
  expect(await has()).toBe(false);
  await vi.waitFor(async () => expect(await has()).toBe(true), { timeout: 10_000 });
});
