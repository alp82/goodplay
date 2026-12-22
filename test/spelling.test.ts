import { beforeAll, describe, expect, test } from "vitest";
import { countSlips, readingsOf } from "../core/catalog/spelling.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();

test.each([
  ["zelda", "zelda", 0], ["zleda", "zelda", 1], ["wicther", "witcher", 1], ["skyrm", "skyrim", 1], ["redemtion", "redemption", 1],
  ["maro", "mario", 1], ["assasin", "assassins", 2], ["", "abc", 3], ["halo", "", 4],
])("%s and %s are %i slips apart", (a, b, slips) => {
  expect(countSlips(a, b)).toBe(slips);
  expect(countSlips(b, a)).toBe(slips);
});

describe("what a word may have been meant as", () => {
  beforeAll(async () => {
    await sql`
      insert into search_words (word, names, popularity) values
        ('zelda', 500, 3000), ('zesda', 1, 0), ('velda', 1, 90), ('maro', 2, 0), ('mario', 900, 2000), ('marlo', 1, 5),
        ('winter', 700, 100), ('witcher', 50, 9000), ('2048', 9, 9), ('god', 900, 50)`;
  });
  const wordsFor = async (...typed: string[]) =>
    (await readingsOf(sql, typed)).map((readings) => readings.map((reading) => reading.word));

  test("the fewest slips come first, then the best known word", async () => {
    expect(await wordsFor("zelta")).toEqual([["zelta", "zelda"]]);
    expect(await wordsFor("wicther")).toEqual([["wicther", "witcher", "winter"]]);
    expect(await wordsFor("maro")).toEqual([["maro", "mario", "marlo"]]);
  });

  test("among words nobody knows the more used one comes first, then the alphabet decides", async () => {
    const unknown = [["dorpel", 1], ["dorpal", 1], ["dorpul", 3], ["dorpol", 1]] as const;
    for (const [word, names] of unknown) await sql`insert into search_words values (${word}, ${names}, 0)`;
    expect(await wordsFor("dorpil")).toEqual([["dorpil", "dorpul", "dorpal", "dorpel", "dorpol"]]);
  });

  test("a common word, a short one and a number are left as they are", async () => {
    expect(await wordsFor("winter", "gof", "2049")).toEqual([["winter"], ["gof"], ["2049"]]);
  });

  test("a changed letter costs less in a long word", async () => {
    const [short, long] = await readingsOf(sql, ["maroi", "wicther"]);
    expect(long![1]!.cost).toBeLessThan(short![1]!.cost);
  });
});
