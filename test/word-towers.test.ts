import { expect, test } from "vitest";
import { Book } from "../app/word-planet/book.ts";
import { IN_TOWER, NONE, readWordFile, writeWordFile } from "../core/word-planet/address.ts";
import { towerRanks } from "../core/word-planet/towers.ts";

const ids = Uint32Array.from({ length: 12 }, (_, i) => i);
const fame = new Float32Array(ids.length).fill(1);
const rows = [0, 1, 2, 3, 4, 5];
const other = [0, 6, 7, 8, 9, 10];

test("a stronger match wins across the seam and the next good cover comes up", () => {
  const lists = [rows, ...Array.from({ length: 40 }, () => [11]), other];
  const about = new Uint8Array(lists.length * ids.length).fill(190);
  about[0] = 180;
  const choose = () => towerRanks(lists, { ids, fame }, about);
  const picked = choose();
  expect([...picked.slice(0, 5)]).toEqual([1, 2, 3, 4, 5]);
  expect([...picked.slice(-5)]).toEqual([0, 1, 2, 3, 4]);
  expect(choose()).toEqual(picked);
  about[5] = 120;
  expect([...choose().slice(0, 5)].sort()).toEqual([0, 1, 2, 3, 4]);
});

test("filtered gaps close, few games stay few, and a less suitable computer tier cannot displace one that runs well", () => {
  const lists = [[0], ...Array.from({ length: 50 }, () => []), rows, ...Array.from({ length: 30 }, () => [11])];
  const about = new Uint8Array(lists.length * ids.length).fill(190);
  about[0] = 220;
  const choose = (turn?: (id: number) => number) => towerRanks(lists, { ids, fame }, about, turn);
  expect([...choose().slice(0, 5)]).toEqual([0, 255, 255, 255, 255]);
  expect(choose()[255]).toBe(1);
  expect(choose(id => Number(id > 0))[255]).toBe(0);
});

test("a filtered tower can change its order before the wall arrives without changing the wall", async () => {
  const best = new Uint16Array(IN_TOWER).fill(NONE);
  best.set(rows);
  const file = { best, places: Uint32Array.from(rows), counts: Uint16Array.of(6), colors: new Uint8Array(18) };
  const book = new Book(file, async () => rows.map(place => ({
    place, id: place, name: String(place), slug: String(place), color: 0, coverImageId: null,
    releaseYear: null, scoreState: "none", combined: null, critics: null, players: null,
  })));
  const tower = Uint8Array.of(1, 2, 3, 4, 5);
  book.takes(book.only(readWordFile(new Uint8Array(writeWordFile({ ...file, tower })).buffer)));
  expect(book.best(0, true)).toEqual([1, 2, 3, 4, 5, 0]);
  expect(book.best(0)).toEqual(rows);
  expect(await book.come([0])).toEqual(rows);
  book.takes(book.only(null));
  expect(book.best(0, true)).toEqual(rows);
});

test("neighbours get ten different games and the more distinctive fit comes first", () => {
  const about = new Uint8Array(2 * ids.length);
  about.fill(190);
  about[0] = 180;
  about[ids.length] = 210;
  // The third game of the first word has little to do with the other one.
  about[ids.length + 2] = 0;
  const picked = towerRanks([rows, other], { ids, fame }, about);
  const a = [...picked.slice(0, 5)].map(pos => rows[pos]);
  const b = [...picked.slice(5)].map(pos => other[pos]);
  expect(new Set([...a, ...b]).size).toBe(10);
  expect(a[0]).toBe(2);
  expect(b[0]).toBe(0);
});

test("distant words may keep the same leader, and an empty wheel needs no covers", () => {
  const lists = [rows, ...Array.from({ length: 19 }, () => [11]), other, ...Array.from({ length: 19 }, () => [11])];
  const about = new Uint8Array(lists.length * ids.length).fill(190);
  const picked = towerRanks(lists, { ids, fame }, about);
  expect([picked[0], picked[100]]).toEqual([0, 0]);
  expect([...towerRanks([[]], { ids, fame }, about)]).toEqual([255, 255, 255, 255, 255]);
});

test("a little-known game can be small but does not displace a familiar leader", () => {
  const about = new Uint8Array(2 * ids.length).fill(190);
  about[ids.length + 1] = 0;
  const known = fame.slice();
  known[1] = 0.1;
  const picked = towerRanks([rows, [11]], { ids, fame: known }, about);
  expect(picked[0]).toBe(0);
  expect(picked[1]).toBe(1);
});
