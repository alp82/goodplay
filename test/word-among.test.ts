import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { WallGame } from "../app/routes/planet-words.ts";
import { Book } from "../app/word-planet/book.ts";
import { Shift } from "../app/word-planet/shift.ts";
import { IN_TOWER, NONE, type WordFile } from "../core/word-planet/address.ts";
import { bestAmong } from "../core/word-planet/common.ts";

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
});

describe("the towers", () => {
  test("take the games that are left, know the ones that were there before, and get all of them back", () => {
    const book = new Book(fileOf([10, 11, 12], [12, 13]), nobody);
    const left = book.only(fileOf([12, 99], [12, 13]));
    const { leave, come } = book.against(left);
    expect([...leave].filter((game) => game !== NONE).map((game) => book.games.places[game]).toSorted()).toEqual([10, 11, 12]);
    expect([...come].filter((game) => game !== NONE).map((game) => book.games.places[game]).toSorted()).toEqual([12, 99]);
    expect(placesOf(book, 0), "Nothing changes before they have gone").toEqual([10, 11, 12]);
    book.takes(left);
    expect([placesOf(book, 0), placesOf(book, 1), book.count(0), book.count(1)]).toEqual([[12, 99], [12, 13], 2, 2]);
    book.takes(book.only(null));
    expect([placesOf(book, 0), book.count(0)]).toEqual([[10, 11, 12], 3]);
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

describe("covers that change with a filter", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const later = (shift: Shift, by: number) => (vi.advanceTimersByTime(by), shift.tick());

  test("go first, and the others come where they were", () => {
    const shift = new Shift(false, () => 1000);
    let swaps = 0;
    later(shift, 5000);
    shift.begin(new Set([1]), () => ((swaps += 1), new Set([2])));
    later(shift, 100);
    expect([shift.of(1, 0) < 1, shift.of(1, 1000), shift.of(7, 0), swaps]).toEqual([true, 1, 1, 0]);
    later(shift, 400);
    expect([swaps, shift.of(2, 0)]).toEqual([1, 0]);
    later(shift, 1000);
    expect([swaps, shift.of(2, 0), shift.of(1, 0)]).toEqual([1, 1, 1]);
  });

  test("follow only the last of several quick choices", () => {
    const shift = new Shift(false, () => 1000);
    const done: string[] = [];
    const chosen = (name: string) => shift.begin(new Set([1]), () => (done.push(name), new Set()));
    later(shift, 5000);
    chosen("one");
    later(shift, 100);
    chosen("another");
    later(shift, 1000);
    expect(done).toEqual(["another"]);
  });

  test("change at once for whoever wants less motion", () => {
    const shift = new Shift(true, () => 1000);
    let swaps = 0;
    later(shift, 5000);
    shift.begin(new Set([1]), () => ((swaps += 1), new Set([2])));
    later(shift, 1);
    expect([swaps, shift.of(2, 1000)]).toEqual([1, 1]);
  });
});
