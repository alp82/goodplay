import { beforeEach, describe, expect, test } from "vitest";
import { stepOf } from "../core/catalog/ages.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { madeUpDatabase } from "./support/database.ts";

const sql = await madeUpDatabase();
const [E, T, M, PEGI_12, PEGI_18, CERO_D, USK_0, USK_12, L, PG, RC] = [3, 5, 6, 10, 12, 16, 18, 20, 28, 35, 39];

beforeEach(async () => {
  await sql`update games set age_rating_ids = '{}'`;
  await sql`delete from steam_store`;
});

/** From which age a game is with these signs on its boxes. */
async function ageWith(signs: number[], { edition = [], igdbId = 1 }: { edition?: number[]; igdbId?: number } = {}): Promise<number | null> {
  await sql`update games set age_rating_ids = ${signs} where igdb_id = ${igdbId}`;
  await sql`update games set age_rating_ids = ${edition} where igdb_id = 3`;
  await rebuildAll(sql);
  return (await sql<[{ age: number | null }]>`select c.age from catalog c join games g on g.id = c.game_id where g.igdb_id = ${igdbId}`)[0].age;
}

test.each([
  ["USK", "0", 0], ["USK", "6", 6], ["USK", "12", 12], ["USK", "16", 16], ["USK", "18", 18],
  ["PEGI", "3", 0], ["PEGI", "7", 6], ["ESRB", "EC", 0], ["ESRB", "E10+", 12], ["ESRB", "T", 12], ["ESRB", "M", 18], ["ESRB", "RP", null],
  ["CERO", "C", 16], ["GRAC", "19+", 18], ["GRAC", "TESTING", null], ["CLASS_IND", "L", 0], ["CLASS_IND", "14", 16],
  ["ACB", "PG", 12], ["ACB", "MA 15+", 16], ["ACB", "RC", null],
])("%s %s is from %s", (board, sign, step) => {
  expect(stepOf(board, sign)).toBe(step);
});

describe("the age of a game", () => {
  test("is the middle one of the USK, PEGI and ESRB", async () => {
    expect(await ageWith([M, PEGI_12, USK_0])).toBe(12);
  });
  test("is the stricter one of two", async () => {
    expect(await ageWith([E, PEGI_12])).toBe(12);
  });
  test("comes from other boards only when none of the three has spoken", async () => {
    expect(await ageWith([E, CERO_D, PG])).toBe(0);
    expect(await ageWith([CERO_D, L, PG])).toBe(12);
  });
  test("counts editions, and no add-ons", async () => {
    expect(await ageWith([USK_0], { edition: [USK_12] })).toBe(12);
    await sql`update games set age_rating_ids = ${[PEGI_18]} where igdb_id = 4`;
    expect(await ageWith([USK_0])).toBe(0);
  });
  test("stays unknown without a word from anybody", async () => {
    expect(await ageWith([])).toBeNull();
    expect(await ageWith([RC])).toBeNull();
  });
  test("is 18 for an erotic game, whatever stands on its box", async () => {
    expect(await ageWith([], { igdbId: 33 })).toBe(18);
    expect(await ageWith([USK_0, T], { igdbId: 33 })).toBe(18);
  });
});
