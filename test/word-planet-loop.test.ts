import { describe, expect, test } from "vitest";
import { Loop } from "../app/word-planet/loop.ts";
import { Wheel } from "../app/word-planet/wheel.ts";

/** Games, rows, rows above those, and how many columns the window shows. */
const HALLS = [1, 2, 3, 5, 8, 9, 15, 16, 20, 33, 34, 37, 40, 100, 240].flatMap((games) => [4, 6.5, 10.6, 20].flatMap((shows) => (games <= 3 ? [1] : games <= 8 ? [2] : [2, 3]).map((rows) => ({ games, rows, shows }))));
const loopOf = (hall: (typeof HALLS)[number] & { above?: number }) => {
  const loop = new Loop();
  loop.lays(hall);
  return loop;
};
/** Places all around it, and a little more. */
const places = ({ many }: Loop) => Array.from({ length: 200 }, (_, k) => (k / 200 - 0.5) * 2.4 * many);
/** Which columns the window shows any of. */
const shown = (loop: Loop, at: number, shows: number) => {
  const all = Array.from({ length: Math.ceil(shows) + 6 }, (_, k) => Math.round(at) + k - Math.ceil(shows / 2) - 3);
  return all.filter((column) => loop.has(column, at) && Math.abs(loop.from(column, at) - loop.middle) < (shows + 1) / 2);
};

describe("the round of a wall", () => {
  test.each(HALLS)("%o has each game once", (hall) => {
    for (const isMoon of [false, true]) for (const above of [0, 2]) {
      const loop = loopOf({ ...hall, above });
      const all = Array.from({ length: loop.many }, (_, k) => k - ((loop.many - 1) >> 1)).flatMap((column) => Array.from({ length: loop.rows + loop.above }, (_, row) => loop.nth(column, row, isMoon)));
      expect(all.filter((game) => game !== null).toSorted((a, b) => a - b)).toEqual(Array.from({ length: hall.games }, (_, game) => game));
    }
  });
  test.each(HALLS)("%o never shows an empty window, and no game twice", (hall) => {
    const loop = loopOf(hall);
    for (const at of loop.isStill ? [0] : places(loop)) {
      const columns = shown(loop, at, hall.shows);
      expect(columns.length).toBeGreaterThanOrEqual(Math.min(loop.many, Math.floor(hall.shows) - 1));
      // The same column a round further would be in sight as well.
      const beside = columns.flatMap((column) => [column - loop.many, column + loop.many]).filter((column) => Math.abs(loop.from(column, at)) < (hall.shows + 1) / 2 - 1e-9);
      expect(loop.isStill ? [] : beside).toEqual([]);
    }
  });
  test("lies still only when all of it fits into the window", () => {
    for (const hall of HALLS) expect(loopOf(hall).isStill).toBe(Math.ceil(hall.games / hall.rows) <= hall.shows - 0.5);
  });
  test("a hand finds the same place under it on the rim, all around and over the gap", () => {
    const loop = loopOf({ games: 37, rows: 3, shows: 10 });
    let last = -Infinity;
    for (const at of places(loop)) {
      expect(loop.back(loop.of(at))).toBeCloseTo(at, 9);
      expect(loop.of(at)).toBeGreaterThan(last);
      last = loop.of(at);
    }
  });
  test("a round further it is the same place", () => {
    const loop = loopOf({ games: 37, rows: 3, shows: 10 });
    const wheel = new Wheel(2, [loop]);
    wheel.fly(2 + 3 * loop.many, 0);
    for (let now = 0; now < 6000; now += 16) wheel.tick(now);
    expect(wheel.at).toBe(2 + 3 * loop.many);
    expect(loop.near(wheel.at)).toBe(2);
    expect(loop.nth(wheel.at, 0)).toBe(loop.nth(2, 0));
    expect(loop.seam(wheel.at)).toBeCloseTo(loop.seam(2)!, 9);
  });
  test("one that lies still gives a little under a hand, and comes back to the middle", () => {
    const loop = loopOf({ games: 3, rows: 1, shows: 10 });
    loop.size = 100;
    const wheel = new Wheel(0, [loop]);
    wheel.grab(0, 0, 0);
    for (let now = 16; now <= 160; now += 16) {
      wheel.drag(-now * 5, now);
      wheel.tick(now);
    }
    expect(wheel.at).toBeGreaterThan(0.1);
    expect(wheel.at).toBeLessThan(0.35);
    wheel.release(160);
    for (let now = 176; now < 1200; now += 16) wheel.tick(now);
    expect(wheel.at).toBe(0);
  });
});
