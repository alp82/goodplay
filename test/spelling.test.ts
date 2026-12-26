import { beforeAll, describe, expect, test } from "vitest";
import { forgetWords, KnownWords, knownWords } from "../core/catalog/known-words.ts";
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
    readingsOf(await knownWords(sql), typed).map((readings) => readings.map((reading) => reading.word));

  test("the fewest slips come first, then the best known word", async () => {
    expect(await wordsFor("zelta")).toEqual([["zelta", "zelda"]]);
    expect(await wordsFor("wicther")).toEqual([["wicther", "witcher", "winter"]]);
    expect(await wordsFor("maro")).toEqual([["maro", "mario", "marlo"]]);
  });

  test("among words nobody knows the more used one comes first, then the alphabet decides", async () => {
    const unknown = [["dorpel", 1], ["dorpal", 1], ["dorpul", 3], ["dorpol", 1]] as const;
    for (const [word, names] of unknown) await sql`insert into search_words values (${word}, ${names}, 0)`;
    forgetWords();
    expect(await wordsFor("dorpil")).toEqual([["dorpil", "dorpul", "dorpal", "dorpel", "dorpol"]]);
  });

  test("a common word, a short one and a number are left as they are", async () => {
    expect(await wordsFor("winter", "gof", "2049")).toEqual([["winter"], ["gof"], ["2049"]]);
  });

  test("a changed letter costs less in a long word", async () => {
    const [short, long] = readingsOf(await knownWords(sql), ["maroi", "wicther"]);
    expect(long![1]!.cost).toBeLessThan(short![1]!.cost);
  });
});

describe("the words in memory", () => {
  // Every word of three letters out of these, and some longer ones that share a beginning.
  const letters = ["a", "b", "c", "d"];
  const all = [...letters.flatMap((a) => letters.flatMap((b) => letters.map((c) => a + b + c))), "abcd", "abdc", "abcabc", "bacdab", "dabcdabc", "ß", "été"];
  const words = new KnownWords(all.toReversed().map((word, index) => ({ word, names: index, popularity: 0 })));

  test.each(["abc", "bca", "abcd", "ab", "dabcadbc", "bbbb", "été"])("near %s are the same as when each is compared on its own", (typed) => {
    for (const most of [1, 2, 3]) {
      const near = words.near(typed, most).map(({ word, slips }) => `${word} ${slips}`);
      expect(near.toSorted()).toEqual(all.map((word) => [word, countSlips(word, typed)] as const).filter(([, slips]) => slips <= most).map(([word, slips]) => `${word} ${slips}`).toSorted());
    }
  });

  test("a word is found by itself, and what isn't there is not", () => {
    expect(words.find("bacdab")).toMatchObject({ word: "bacdab" });
    expect(words.find("bacda")).toBeNull();
    expect(new KnownWords([]).find("a")).toBeNull();
  });
});

test("the shared dictionary keeps no comparison from a previous question, even for an unknown word", () => {
  const words = new KnownWords([]);
  expect(words.near("portall", 2)).not.toBe(words.near("portall", 2));
});
