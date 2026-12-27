import { describe, expect, test } from "vitest";
import { WALL } from "../app/word-planet/groups.ts";
import { lineOf } from "../app/word-planet/hall.ts";
import type { Hit, Play } from "../app/word-planet/play.ts";
import { Round } from "../app/word-planet/round.ts";
import { headOf } from "../app/word-planet/sizes.ts";
import { Travel } from "../app/word-planet/travel.ts";
import { Walls } from "../app/word-planet/walls.ts";
import { ROUND_OF_WORDS } from "../app/word-planet/words.ts";

/** How much of a window is free above the line, which grows with it as `line.css` says. */
const freeOf = (wide: number, high: number) => high - 46 - 2.75 * Math.min(34, Math.max(22, 22 + (wide - 1300) * 0.0087));

/** Before the wall of a word that has so many games, and what is drawn there. */
function before(wide: number, high: number, many: number) {
  const [covers, games, tall]: [Hit[], number[], number] = [[], Array.from({ length: many }, (_, game) => game), freeOf(wide, high)];
  const play = {
    book: { left: () => ROUND_OF_WORDS, count: () => many, best: () => games.slice(0, 15), wall: () => games, turnedTo: () => {}, isLess: false },
    glass: { measure: (text: string, size: number) => text.length * size * 0.5, soon: () => {}, shape: () => {}, say: () => {}, seam: () => {}, ratio: 1 }, secrets: { ofWord: () => 0, of: () => 0 },
    wide, tall, deep: high, free: tall + 10, over: 0, isPhone: false, calm: false, pointer: null, say: () => {}, travel: new Travel(false), hints: { of: () => 0 }, label: () => {},
    put: (game: number, x: number, y: number, w: number, { turn = 0, alpha = 1 }: { turn?: number; alpha?: number }) => alpha > 0.02 && covers.push({ game, x, y, w, turn }),
  } as unknown as Play;
  const round = new Round(play, 1);
  round.jumps(WALL);
  const walls = new Walls(play, round);
  const wall = walls.center;
  const draws = (at: number): Hit[] => {
    wall.wheel.put(at);
    covers.length = 0;
    round.drawCovers(1000, 16);
    return [...covers];
  };
  return { play, round, wall, draws };
}
/** The highest point of a cover, and how far it reaches to the sides, also while a hand on it makes it larger. */
function edgesOf({ x, y, w, turn = 0 }: Hit) {
  const [half, tall] = [(w * 1.035) / 2, (w * 1.035) / 1.5];
  const [across, up] = [half * Math.cos(turn) + tall * Math.abs(Math.sin(turn)), tall * Math.cos(turn) + half * Math.abs(Math.sin(turn))];
  return { top: y - up, from: x - across, to: x + across, foot: y + up };
}

const WINDOWS = [[1280, 720], [1440, 900], [1920, 1080], [1900, 1300], [2450, 1950], [2590, 1980], [1366, 768], [1920, 950], [3440, 1440], [1280, 560], [1024, 1300], [900, 1400]] as const;

describe.each(WINDOWS)("before a wall in a window of %i x %i", (wide, high) => {
  const head = headOf(wide);

  test.each([1, 3, 6, 9, 33, 40, 60, 111, 240, 5000])("each of %i games can be seen whole, and none twice", (many) => {
    const { wall: { loop, games }, draws } = before(wide, high, many);
    const whole = new Set<number>();
    for (let at = 0; at < (loop.isStill ? 1 : loop.many); at += 1) {
      const covers = draws(loop.near(at));
      const twice = covers.filter(({ game, x }, k) => x > 0 && x < wide && covers.findIndex((one) => one.game === game && one.x > 0 && one.x < wide) !== k);
      expect(twice).toEqual([]);
      for (const cover of covers) {
        const { top, from, to } = edgesOf(cover);
        expect(top, `Game ${cover.game} hangs below the page's head`).toBeGreaterThan(head);
        if (from > 0 && to < wide) whole.add(cover.game);
      }
    }
    expect(whole.size).toBe(Math.min(many, games.length));
  });

  test("whole rows fill the sky, and the keys lead to each of them", () => {
    const { round, wall: { loop }, draws } = before(wide, high, 5000);
    const middle = draws(0).filter(({ x }) => Math.abs(x - wide / 2) < 1).toSorted((a, b) => a.y - b.y);
    expect(middle).toHaveLength(loop.rows + loop.above);
    expect(edgesOf(middle[0]!).top - head, "No room for half a row").toBeLessThan(round.wallTile * (round.isLow ? 0.5 : 0.35));
    expect(middle.map(({ y }) => y)).toEqual(middle.map((_, row) => expect.closeTo(round.spotOf(0, lineOf(loop, row)).y, 5)));
  });
});

test("covers hardly change their size for that", () => {
  // As large as they were when a row hung half behind the page's head.
  const WERE = [[1280, 720, 91], [1440, 900, 125], [1920, 1080, 159], [1900, 1300, 202], [2450, 1950, 327], [2590, 1980, 332]] as const;
  for (const [wide, high, tile] of WERE) {
    const by = before(wide, high, 111).round.wallTile / tile;
    expect(by, `${wide} x ${high}`).toBeGreaterThan(0.8);
    expect(by, `${wide} x ${high}`).toBeLessThan(1.2);
  }
});
