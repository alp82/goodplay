import { describe, expect, test } from "vitest";
import type { WallGame } from "../app/word-planet/walls.server.ts";
import { Book } from "../app/word-planet/book.ts";
import { IN_TOWER, NONE, type WordFile } from "../core/word-planet/address.ts";
import { bestAmong, turnByTurn } from "../core/word-planet/common.ts";

/** A planet of words from the games of each word, by their places on the map. */
function fileOf(...words: number[][]): WordFile {
  const places = [...new Set(words.flat())];
  const best = new Uint16Array(words.length * IN_TOWER).fill(NONE);
  for (const [word, own] of words.entries()) for (const [k, place] of own.entries()) best[word * IN_TOWER + k] = places.indexOf(place);
  return { places: Uint32Array.from(places), best, counts: Uint16Array.from(words, ({ length }) => length), colors: new Uint8Array(places.length * 3) };
}
const placesOf = (book: Book, word: number) => book.best(word).map((game) => book.games.places[game]);
const nobody = (): Promise<WallGame[]> => Promise.resolve([]);

describe("the best of a word among the games that a filter leaves", () => {
  const fame = Float32Array.from([0.9, 0.8, 0.1, 0.7, 0.6]);
  const among = (left: number[], line: number[], most: number) => bestAmong([0, 1, NONE], Uint8Array.from(line), { rows: left, fits: (row) => left.includes(row), fame, most });

  test("are those from its wall in their order, and then whoever has the word at all", () => {
    expect(among([1, 0, 2, 4], [255, 255, 255, 255, 255], 5)).toEqual([0, 1, 4, 2]);
    expect(among([1, 2, 3], [255, 255, 0, 255, 255], 5)).toEqual([1, 3]);
  });
  test("are as many as there is room for", () => {
    expect(among([0, 1, 2, 3], [255, 255, 255, 255, 255], 1)).toEqual([0]);
    expect(among([], [255, 255, 255, 255, 255], 5)).toEqual([]);
  });
  test("begin with an earlier turn, and each turn keeps the usual order", () => {
    const line = Uint8Array.from([255, 255, 255, 255, 255]);
    const turns = [[4, 1], [], [0, 2, 3]].map((rows) => ({ rows, fits: (row: number) => rows.includes(row) }));
    const best = (count: number) => turnByTurn(turns, count, (turn, most) => bestAmong([0, 1, NONE], line, { ...turn, fame, most }));
    expect(best(5)).toEqual([1, 4, 0, 3, 2]);
    expect(best(3)).toEqual([1, 4, 0]);
  });
});

describe("the towers", () => {
  test("take the games that are left, know the ones that were there before, and get all of them back", () => {
    const book = new Book(fileOf([10, 11, 12], [12, 13]), nobody);
    const left = book.only(fileOf([12, 99], [12, 13]));
    expect(placesOf(book, 0), "Nothing changes before everything has its new place").toEqual([10, 11, 12]);
    book.takes(left);
    expect([placesOf(book, 0), placesOf(book, 1), book.count(0), book.count(1)]).toEqual([[12, 99], [12, 13], 2, 2]);
    book.takes(book.only(null));
    expect([placesOf(book, 0), book.count(0)]).toEqual([[10, 11, 12], 3]);
  });

  test("a word without a game that fits isn't there any more, and comes back with its games", () => {
    const book = new Book(fileOf([10, 11], [12], [10]), nobody);
    const there = () => book.left().map(({ at }) => at);
    expect([there(), book.isLess]).toEqual([[0, 1, 2], false]);
    book.takes(book.only(fileOf([10], [], [10])));
    expect([there(), book.isLess]).toEqual([[0, 2], true]);
    book.takes(book.only(null));
    expect([there(), book.isLess]).toEqual([[0, 1, 2], false]);
  });

  test("the wall that somebody stands before comes along with the filter", () => {
    const asked: number[][] = [];
    const book = new Book(fileOf([10, 11], [12]), (words) => (asked.push(words), Promise.resolve([])));
    book.takes(book.only(fileOf([11], [12])), { word: 0, games: [{ id: 6, name: "Skerry Light", place: 11, color: 0 } as WallGame] });
    expect([book.wall([0])?.map((game) => book.games.places[game]), asked]).toEqual([[11], []]);
  });

  test("forget how a game runs as soon as something else is left, and keep its name", () => {
    const book = new Book(fileOf([10, 11], [12]), nobody);
    book.takes(book.only(fileOf([11], [12])), { word: 0, games: [{ id: 6, name: "Skerry Light", place: 11, color: 0, hint: "well" } as WallGame] });
    const [game] = book.wall([0])!;
    expect(book.told(game!)).toMatchObject({ name: "Skerry Light", hint: "well" });
    book.takes(book.only(null));
    expect(book.told(game!)).toMatchObject({ name: "Skerry Light", hint: null });
  });

  test("hang up no wall that was asked for before the filter changed", async () => {
    let arrives = (_: WallGame[]) => {};
    const book = new Book(fileOf([10, 11], [12]), () => new Promise((resolve) => (arrives = resolve)));
    const coming = book.come([0]);
    book.takes(book.only(fileOf([11], [12])));
    arrives([{ id: 5, name: "Ashfall Keep", place: 10, color: 0 } as WallGame]);
    expect(await coming).toBeNull();
    const now = book.come([0]);
    arrives([{ id: 6, name: "Skerry Light", place: 11, color: 0 } as WallGame]);
    expect((await now)?.map((game) => book.games.places[game])).toEqual([11]);
  });
});
