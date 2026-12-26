import { describe, expect, test } from "vitest";
import type { Rect } from "../app/back/rect.ts";
import { OPEN, WALL } from "../app/word-planet/groups.ts";
import { type Goal, Landing } from "../app/word-planet/landing.ts";
import type { CoverLook } from "../app/word-planet/paint/looks.ts";
import type { Parts } from "../app/word-planet/parts.ts";
import type { Hit, Play } from "../app/word-planet/play.ts";
import { partWaits, ringGoes, rowGoes } from "../app/word-planet/ripple.ts";
import { Round } from "../app/word-planet/round.ts";
import type { Drawn } from "../app/word-planet/travel.ts";
import { Side } from "../app/word-planet/side.ts";
import { turnTo } from "../app/word-planet/turn-to.ts";
import { Wall } from "../app/word-planet/walls.ts";
import { ROUND_OF_WORDS } from "../app/word-planet/words.ts";

const PICTURE = 1000 / 60;
/** Where the page has its cover. */
const PAGE: Rect = { left: 850, top: 130, width: 240, turn: 0 };
/** The planet, and how large a cover of its wall is. */
const [AROUND, SIZE] = [{ x: 720, y: 2600, r: 2000 }, 130];
interface Was extends Drawn {
  seen: number;
}

/** Three rows of eleven covers around the planet. The game says where one hangs: 5 is the middle of the upper row, 16 of the one below it. */
const wallOf = (rolled = 0): Map<number, Drawn> => new Map(Array.from({ length: 33 }, (_, game) => {
  const [turn, high] = [((game % 11) - 5 + rolled) * 0.075, AROUND.r + 620 - Math.floor(game / 11) * 190];
  return [game, { x: AROUND.x + Math.sin(turn) * high, y: AROUND.y - Math.cos(turn) * high, size: SIZE, turn }];
}));
const hitOf = (wall: Map<number, Drawn>, game: number): Hit => {
  const { x, y, size, turn } = wall.get(game)!;
  return { game, x, y, w: size, turn };
};

function stage(isPhone = false) {
  const now = new Map<number, Was>();
  const landing = new Landing((game, at, look: CoverLook) => void now.set(game, { ...at, seen: look.alpha ?? 1 }), isPhone);
  const followed: number[] = [];
  let wall = wallOf();
  const goal = (game: number | null): Goal => ({ own: game === null ? null : hitOf(wall, game), seen: { page: PAGE, light: (away) => (away < 1.4 ? 0.14 : 0), onCover: ({ x }) => followed.push(x) }, around: AROUND, high: 900 });
  const paint = (since = PICTURE) => {
    now.clear();
    landing.begin(since);
    for (const [game, at] of wall) {
      if (landing.isOn) landing.takes(game, at, {});
      else now.set(game, { ...at, seen: 1 });
    }
    landing.end();
    return new Map(now);
  };
  return {
    landing, paint, followed, goal,
    get wall() {
      return wall;
    },
    rolls: (by: number) => (wall = wallOf(by)),
    goes: (to: "wall" | "page", game: number | null) => landing.goes(to, goal(game)),
    /** So many milliseconds, picture after picture. */
    runs(time: number) {
      const pictures: Map<number, Was>[] = [];
      for (let t = 0; t < time && landing.isOn; t += PICTURE) pictures.push(paint());
      return pictures;
    },
  };
}
const middleOf = ({ left, top, width }: Rect) => [left + width / 2, top + width / 1.5];
/** How far three covers of a row are from standing as they do on the wall: 0 when the row is one piece, as large and as turned as it likes. */
function bends(row: Was[], home: Drawn[]): number {
  const shape = ([a, b, c]: Drawn[]) => [Math.hypot(b!.x - a!.x, b!.y - a!.y) / a!.size, Math.hypot(c!.x - b!.x, c!.y - b!.y) / a!.size, c!.turn - a!.turn];
  const [is, was] = [shape(row), shape(home)];
  return Math.max(...is.map((one, k) => Math.abs(one - was[k]!)));
}

describe("the way from a game's page back to its wall", () => {
  test("begins with the picture that the page has, with its neighbours beside it", () => {
    const { goes, paint } = stage();
    void goes("wall", 16);
    const first = paint(0);
    const own = first.get(16)!;
    expect([own.x, own.y, own.size, own.turn, own.seen]).toEqual([...middleOf(PAGE), PAGE.width, 0, 1]);
    for (const [game, side] of [[15, -1], [17, 1]] as const) {
      const beside = first.get(game)!;
      expect(Math.sign(beside.x - own.x)).toBe(side);
      expect(Math.abs(beside.y - own.y) / own.size, "They stand in one line").toBeLessThan(0.1);
      expect(beside.seen).toBeCloseTo(0.14);
    }
    expect(first.has(5), "The rows above and below aren't there yet").toBe(false);
  });
  test("ends with every cover at its own place, and says so once", async () => {
    const { goes, runs, wall, landing } = stage();
    const landed = goes("wall", 16);
    const last = runs(3000).at(-1)!;
    expect(landing.isOn).toBe(false);
    expect(await landed).toBe(true);
    for (const [game, home] of wall) {
      const is = last.get(game)!;
      expect(Math.hypot(is.x - home.x, is.y - home.y)).toBeLessThan(0.4);
      expect(is.seen).toBeGreaterThan(0.98);
    }
  });
  test("keeps the row in one piece, and it settles in one movement, without going too far", () => {
    const { goes, runs, wall } = stage();
    void goes("wall", 16);
    const pictures = runs(3000);
    const home = [15, 16, 17].map((game) => wall.get(game)!);
    for (const now of pictures) expect(bends([15, 16, 17].map((game) => now.get(game)!), home)).toBeLessThan(0.13);
    const own = pictures.map((now) => now.get(16)!);
    for (const way of ["x", "y", "size", "turn"] as const) {
      const left = own.map((one) => (one[way] - home[1]![way]) * Math.sign(own[0]![way] - home[1]![way]));
      for (const [k, far] of left.entries()) {
        expect(far, `${way} goes too far`).toBeGreaterThan(-1e-6);
        expect(far, `${way} turns round`).toBeLessThanOrEqual((left[k - 1] ?? Infinity) + 1e-6);
      }
    }
  });
  test("lets the wall grow around it, ring by ring", () => {
    const { goes, runs } = stage();
    void goes("wall", 16);
    const pictures = runs(3000);
    const comes = (game: number) => pictures.findIndex((now) => (now.get(game)?.seen ?? 0) > 0.5);
    expect(comes(5)).toBeGreaterThan(comes(17));
    expect(comes(7)).toBeGreaterThan(comes(5));
    expect(comes(10)).toBeGreaterThan(comes(7));
    expect(rowGoes("wall", { along: 5, down: 0, ring: 5 }).wait).toBe(rowGoes("wall", { along: 0, down: 0, ring: 0 }).wait);
    expect(ringGoes("wall", { along: 0, down: 1, ring: 1 }).wait).toBeGreaterThan(rowGoes("wall", { along: 0, down: 0, ring: 0 }).wait);
  });
  test("brings the ground, the word, the die and the arrows after the covers, one after the other, from a little lower", () => {
    const { goes, runs, landing, paint } = stage();
    expect(landing.part("ground")).toEqual({ down: 0, seen: 1 });
    void goes("wall", 16);
    paint(0);
    expect(landing.part("word")).toEqual({ down: 27, seen: 0 });
    runs(600);
    const seen = (["ground", "word", "die", "arrows"] as const).map((part) => landing.part(part).seen);
    expect(seen).toEqual(seen.toSorted((a, b) => b - a));
    runs(3000);
    expect(landing.part("arrows")).toEqual({ down: 0, seen: 1 });
    expect(partWaits("page", "arrows"), "And on the way out they are the first").toBeLessThan(partWaits("page", "ground"));
  });
  test("of a game that doesn't hang there all covers come around the place where the page has it", () => {
    const { goes, runs, wall } = stage();
    void goes("wall", null);
    const pictures = runs(3000);
    expect([...pictures[0]!.values()].every(({ seen }) => seen < 0.1)).toBe(true);
    expect(pictures.at(-1)!.size).toBe(wall.size);
  });
});

describe("the way from a wall into a game's page", () => {
  test("is the same one backwards: the cover and its row go to where the page has them, and everything else leaves", async () => {
    const { goes, runs, followed } = stage();
    const landed = goes("page", 16);
    const last = runs(3000).at(-1)!;
    expect(await landed).toBe(true);
    const own = last.get(16)!;
    expect(Math.hypot(own.x - middleOf(PAGE)[0]!, own.y - middleOf(PAGE)[1]!)).toBeLessThan(0.4);
    expect(own.size).toBeCloseTo(PAGE.width, 0);
    expect(last.get(17)?.seen ?? 0).toBeLessThan(0.02);
    expect(followed.length, "Whoever holds a picture above it goes along").toBeGreaterThan(10);
  });
});

describe("whoever does something on the way", () => {
  test("turns it round where it is, without a jump, and the way before says that it hasn't landed", async () => {
    const { goes, runs, paint, wall } = stage();
    const home = goes("wall", 16);
    const before = runs(200).at(-1)!;
    const back = goes("page", 16);
    expect(await home).toBe(false);
    const after = paint();
    for (const game of [15, 16, 17]) {
      const [is, was] = [after.get(game)!, before.get(game)!];
      expect(Math.hypot(is.x - was.x, is.y - was.y)).toBeLessThan(25);
      expect(Math.abs(is.seen - was.seen)).toBeLessThan(0.25);
    }
    runs(100);
    const again = goes("wall", 16);
    expect(await back).toBe(false);
    const last = runs(3000).at(-1)!;
    expect(await again).toBe(true);
    expect(last.get(16)!.x).toBeCloseTo(wall.get(16)!.x, 0);
  });
  test("finds everything where it hangs when the page had hidden it already", async () => {
    const { goes, runs, landing, paint, wall } = stage();
    const there = goes("page", 16);
    runs(500);
    landing.stops();
    expect(await there).toBe(false);
    expect(paint().get(16)).toMatchObject(wall.get(16)!);
    void goes("wall", 16);
    expect(paint(0).get(16)!.size, "And the way back begins with the page's picture").toBe(PAGE.width);
  });
  test("may press another cover, which then goes to the page from where it was", async () => {
    const { goes, runs, landing, wall, paint } = stage();
    const home = goes("wall", 16);
    const now = runs(300).at(-1)!;
    const seen = now.get(5)!;
    expect(landing.placeOf({ game: 5, x: seen.x, y: seen.y, w: seen.size })).toMatchObject({ x: wall.get(5)!.x, y: wall.get(5)!.y, w: SIZE });
    const other = goes("page", 5);
    expect(await home).toBe(false);
    const next = paint().get(5)!;
    expect(Math.hypot(next.x - seen.x, next.y - seen.y)).toBeLessThan(25);
    const last = runs(3000).at(-1)!;
    expect(await other).toBe(true);
    expect(last.get(5)!.size).toBeCloseTo(PAGE.width, 0);
    expect(last.has(16)).toBe(false);
  });
  test("may roll the wall, and all of it goes along at once", () => {
    const { goes, runs, rolls, paint, wall, landing } = stage();
    void goes("wall", 16);
    const before = runs(300).at(-1)!.get(16)!;
    const by = rolls(0.4).get(16)!.x - wall.get(16)!.x;
    // The own cover is the one that hangs nearest to where it hung.
    expect(paint(0).get(16)!.x - before.x).toBeCloseTo(by, 0);
    const last = runs(3000).at(-1)!;
    expect(landing.isOn).toBe(false);
    expect(last.get(16)!.x).toBeCloseTo(wallOf(0.4).get(16)!.x, 0);
  });
});

describe("the wall turns below the page", () => {
  const playOf = (count: number, isPhone = false): Play => {
    const [wide, tall] = isPhone ? [412, 793] : [2450, 1850];
    const book = { left: () => ROUND_OF_WORDS, best: () => Array.from({ length: Math.min(18, count) }, (_, k) => k), wall: () => null, count: () => count };
    const glass = { measure: (text: string, size: number) => text.length * size * 0.5, soon: () => {}, shape: () => {} };
    return { book, glass, wide, tall, deep: tall + (isPhone ? 122 : 100), free: tall, over: 0, isPhone, calm: false, pointer: null } as unknown as Play;
  };
  /** Before the wall of a word with so many games. */
  function before(count: number, { level = WALL as number, isPhone = false } = {}) {
    const play = playOf(count, isPhone);
    const side = isPhone ? new Side(play, 0) : null;
    const round = side ?? new Round(play);
    round.jumps(level);
    const wall = new Wall(round, [round.center]);
    const parts = { play, round, side, walls: { center: wall }, approach: { zoom: { to: level, at: level } }, sky: { opened: { is: false } } } as unknown as Parts;
    /** Where one column hangs now, or on a phone one row: each of them only once. */
    const hangs = (one: number): Hit => {
      const { loop, wheel: { at } } = wall;
      const by = loop.from(loop.near(one, loop.isStill ? 0 : at), at) - loop.middle;
      const { x, y } = side ? side.spotOf(0, by) : round.spotOf(by, 1);
      return { game: one, x, y, w: round.wallTile };
    };
    return { round, side, wall, parts, hangs };
  }

  test.each([[-3, 1100], [0, 900], [2, 640], [4, 1800]])("until the cover, %i columns from the middle, hangs right below the place where the page has it, at %i", (away, x) => {
    const { parts, hangs } = before(500);
    const place = turnTo(parts, hangs(away), { x, y: 300 });
    expect(place.x).toBeCloseTo(x, 0);
    // That is where the picture will have it, at the same height above the ground.
    expect(hangs(away).x).toBeCloseTo(place.x, 0);
    expect(hangs(away).y).toBeCloseTo(place.y, 0);
  });
  test.each([[60, false], [500, false], [60, true], [500, true]])("on a wall of %i games that goes round, from wherever it stood, the nearest one comes there, also over the line where a round begins (phone: %s)", (count, isPhone) => {
    const { wall, parts, hangs } = before(count, { isPhone });
    const { loop, wheel } = wall;
    expect(loop.isStill).toBe(false);
    const [goal, half] = [isPhone ? { x: 80, y: 420 } : { x: 640, y: 300 }, isPhone ? 2 : 4];
    let isOver = 0;
    for (let rolled = -loop.many * 1.5; rolled < loop.many * 1.5; rolled += 0.7) for (const away of [-half, -1, 0, 1, half]) {
      wheel.put(rolled);
      const one = Math.round(rolled) + away;
      const from = hangs(one);
      const is = loop.of(wheel.at);
      const place = turnTo(parts, from, goal);
      const now = hangs(one);
      expect(Math.hypot(now.x - place.x, now.y - place.y), `rolled ${rolled}, column ${one}`).toBeLessThan(1);
      expect(isPhone ? now.y : now.x).toBeCloseTo(isPhone ? goal.y : goal.x, 0);
      // It never goes the long way round.
      expect(Math.abs(loop.of(wheel.at) - is)).toBeLessThan((loop.many + loop.gap) / 2 + 1);
      if (Math.abs(loop.seam(wheel.at)!) < half) isOver += 1;
    }
    expect(isOver, "The line was in sight, too").toBeGreaterThan(10);
  });
  test.each([[1, false], [7, false], [12, false], [2, true], [5, true]])("but one with %i games lies still, and the cover hangs where it always does (phone: %s)", (count, isPhone) => {
    const { wall, parts, hangs } = before(count, { isPhone });
    expect(wall.loop.isStill).toBe(true);
    const from = hangs(0);
    const place = turnTo(parts, from, { x: 640, y: 300 });
    expect(Math.hypot(place.x - from.x, place.y - from.y)).toBeLessThan(0.01);
    expect(wall.wheel.at).toBe(0);
  });
  test("on a phone nobody has to look for it above the window after they have scrolled the page far down", () => {
    const { side, parts, hangs } = before(500, { isPhone: true });
    expect(turnTo(parts, hangs(3), { x: 80, y: -5000 }).y).toBeCloseTo(side!.spotOf(1, -1).y, 0);
  });
  test("and not while only its column is open, where the wall hasn't begun", () => {
    const { wall, parts, hangs } = before(500, { level: OPEN });
    const from = hangs(1);
    expect(turnTo(parts, from, { x: 640, y: 300 })).toEqual(from);
    expect(wall.wheel.at).toBe(0);
  });
});
