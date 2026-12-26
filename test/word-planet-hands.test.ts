import { Travel } from "../app/word-planet/travel.ts";
import { ROUND_OF_WORDS } from "../app/word-planet/words.ts";
import { describe, expect, test } from "vitest";
import { WALL } from "../app/word-planet/groups.ts";
import { Lanes, litBy } from "../app/word-planet/lanes.ts";
import { landOn } from "../app/word-planet/columns.ts";
import { MiddleName } from "../app/word-planet/middle-name.ts";
import { Moments } from "../app/word-planet/moments.ts";
import { arrowAt, BESIDE, curveOf, roomBefore } from "../app/word-planet/place-arrows.ts";
import type { Play } from "../app/word-planet/play.ts";
import { Round } from "../app/word-planet/round.ts";
import { plain, Wheel } from "../app/word-planet/wheel.ts";

const PICTURE = 1000 / 60;

describe("the name in the middle of the whole planet", () => {
  const after = (name: MiddleName, lit: number, time: number) => {
    for (let t = 0; t < time; t += PICTURE) name.tick(lit, PICTURE);
    return [name.land, name.seen];
  };
  test("comes with the light of a column and goes with it, softly", () => {
    const name = new MiddleName();
    expect(after(name, -1, 1000)).toEqual([-1, 0]);
    name.tick(4, PICTURE);
    expect(name.seen).toBeGreaterThan(0);
    expect(name.seen).toBeLessThan(0.3);
    expect(after(name, 4, 200)).toEqual([4, 1]);
    // While it goes it is still the same one.
    const [land, seen] = after(name, -1, 200);
    expect(land).toBe(4);
    expect(seen).toBeLessThan(1);
    expect(seen).toBeGreaterThan(0);
    expect(after(name, -1, 300)[1]).toBe(0);
  });
  test("doesn't blink from one column to the next, also across a narrow gap", () => {
    const name = new MiddleName();
    after(name, 4, 200);
    expect(after(name, -1, 80)).toEqual([4, 1]);
    expect(after(name, 5, PICTURE)).toEqual([5, 1]);
  });
  test("is that of the columns that lie there, and in the middle and between two areas there are none", () => {
    const play = { book: { left: () => ROUND_OF_WORDS, best: () => [], count: () => 9 }, glass: { measure: () => 10 }, moments: new Moments(), wide: 1440, tall: 780, deep: 880, free: 790, over: 0, isPhone: false, calm: false, pointer: null } as unknown as Play;
    const round = new Round(play);
    round.jumps(0);
    const along = (down: number) => Array.from({ length: 3600 }, (_, k) => landOn(round, (k / 3600) * round.span, down));
    const outside = along(0.05);
    expect(new Set(outside)).toEqual(new Set([-1, ...round.blocks.keys()]));
    // Seven areas, and a gap before each of them.
    expect(outside.filter((land, k) => land < 0 && outside.at(k - 1)! >= 0)).toHaveLength(round.areas.length);
    expect(outside.filter((land) => land < 0).length / outside.length, "Most of it are columns").toBeLessThan(0.1);
    expect(new Set(along(0.8))).toEqual(new Set([-1]));
  });
});

describe("the lane that somebody points at", () => {
  test("a light never takes any away, and a dark cover gets more of it than a bright one", () => {
    for (const light of [0.4, 0.6, 0.96, 1.16]) for (const lit of [0, 0.3, 1]) expect(litBy(lit, light).light).toBeGreaterThanOrEqual(light);
    expect(litBy(1, 0.6).light - 0.6).toBeGreaterThan(litBy(1, 1.16).light - 1.16);
    expect(litBy(0, 0.8)).toEqual({ light: 0.8, glow: 0 });
  });
  test("it comes and goes softly, and from one lane to the next both have some of it", () => {
    const lanes = new Lanes(3);
    lanes.tick(PICTURE, (land) => land === 0);
    expect(lanes.of(0)).toBeGreaterThan(0);
    expect(lanes.of(0)).toBeLessThan(0.3);
    for (let k = 0; k < 60; k += 1) lanes.tick(PICTURE, (land) => land === 0);
    expect(lanes.of(0)).toBeGreaterThan(0.99);
    for (let k = 0; k < 6; k += 1) lanes.tick(PICTURE, (land) => land === 1);
    expect(Math.min(lanes.of(0), lanes.of(1))).toBeGreaterThan(0.3);
    expect(lanes.of(2)).toBe(0);
    for (let k = 0; k < 120; k += 1) lanes.tick(PICTURE, () => false);
    expect([0, 1, 2].map((land) => lanes.of(land))).toEqual([0, 0, 0]);
  });
  test("what lies half in it gets half of the light, also where the angles begin anew", () => {
    const lanes = new Lanes(1);
    lanes.lit = [{ turn: 1, wide: 0.4, lit: 1 }];
    expect([lanes.at(1.2, 0.1), lanes.at(1.2 - 2 * Math.PI, 0.1), lanes.at(2, 0.1)]).toEqual([1, 1, 0]);
    expect(lanes.at(1, 0.1)).toBeCloseTo(0.55);
  });
});

const PACE = { from: 2, to: 13, takes: 2.8 };
/** A wall that somebody rolls with an arrow, picture by picture. */
function wall() {
  const columns = plain(1);
  columns.size = 150;
  const wheel = new Wheel(0, [columns]);
  let now = 0;
  wheel.tick(now);
  return {
    wheel,
    get now() {
      return now;
    },
    /** Goes on for so long, and gives how far it went in each picture, by the second. */
    goes(seconds: number, each: () => void = () => {}): number[] {
      return Array.from({ length: Math.round((seconds * 1000) / PICTURE) }, () => {
        const from = wheel.at;
        now += PICTURE;
        each();
        wheel.tick(now);
        return ((wheel.at - from) / PICTURE) * 1000;
      });
    },
  };
}
/** The most that it got faster or slower from one picture to the next. */
const jolt = (speeds: number[]) => Math.max(...speeds.slice(1).map((speed, k) => Math.abs(speed - speeds[k]!)));

describe("an arrow of the wall", () => {
  test("held, it begins slowly, gets faster and faster up to its limit, and runs out once it is let go", () => {
    const one = wall();
    const held = one.goes(4, () => one.wheel.push(1, PACE));
    expect(held[20]).toBeLessThan(2.3);
    expect(held.every((speed, k) => k === 0 || speed >= held[k - 1]! - 1e-6)).toBe(true);
    expect(held[90]).toBeGreaterThan(2 * held[20]!);
    expect(held.at(-1)).toBeCloseTo(13, 0);
    one.wheel.coast({ to: 6, way: 1, end: Infinity }, one.now);
    const out = one.goes(3);
    expect(jolt([held.at(-1)!, ...out])).toBeLessThan(1.5);
    expect(out.at(-1)).toBeCloseTo(0);
    expect(one.wheel.at).toBeCloseTo(Math.round(one.wheel.at), 5);
  });
  test("one press goes on by as much as it is meant to, without a jolt", () => {
    const one = wall();
    one.goes(0.08, () => one.wheel.push(1, PACE));
    one.wheel.coast({ to: 6, way: 1, end: Infinity }, one.now);
    expect(jolt([0, ...one.goes(3)])).toBeLessThan(3);
    expect(one.wheel.at).toBe(6);
  });
  test("it never goes past the last games", () => {
    const one = wall();
    one.goes(3, () => one.wheel.push(1, PACE));
    const end = Math.ceil(one.wheel.at) + 2;
    one.wheel.coast({ to: end, way: 1, end }, one.now);
    one.goes(3);
    expect(one.wheel.at).toBe(end);
  });
  test("a hand that takes hold of it stops it at once, and holds it", () => {
    const one = wall();
    one.goes(2, () => one.wheel.push(1, PACE));
    const { at } = one.wheel;
    one.wheel.grab(0, 0, one.now);
    one.goes(0.3, () => one.wheel.push(1, PACE));
    expect(one.wheel.at).toBeCloseTo(at, 5);
  });
  test("pressed while it already runs, it gets no slower", () => {
    const one = wall();
    one.goes(3, () => one.wheel.push(1, PACE));
    one.wheel.coast({ to: 6, way: 1, end: Infinity }, one.now);
    const runs = one.goes(0.1).at(-1)!;
    expect(Math.min(...one.goes(0.4, () => one.wheel.push(1, PACE)))).toBeGreaterThan(runs - 0.5);
  });
});

/** The planet before a wall in a window of this size, whose line begins there. */
function before(wide: number, tall: number) {
  const play = {
    book: { left: () => ROUND_OF_WORDS, count: () => 100, best: () => [] },
    glass: { measure: (text: string, size: number) => text.length * size * 0.62, soon: () => {} },
    moments: new Moments(), wide, tall, deep: tall + 100, free: tall + 10, over: 0, isPhone: false, calm: false, pointer: null, label: () => {}, put: () => {}, say: () => {}, travel: new Travel(false),
  } as unknown as Play;
  const round = new Round(play, 0);
  round.jumps(WALL);
  return { play, round };
}
describe("the arrows lie on the ground below the wall", () => {
  const windows = [700, 820, 1024, 1280, 1440, 1920, 2450, 3440].flatMap((wide) => [560, 600, 780, 1000, 1400, 1850].map((tall) => [wide, tall] as const));
  test.each(windows)("in a window of %i by %i they lie on no cover, on no word, not on the die and above the line", (wide, tall) => {
    const { play, round } = before(wide, tall);
    const room = roomBefore(play, round.look)!;
    const { x, y, r, s } = round.look;
    const at = arrowAt(curveOf(round.look), room, 1);
    expect(at.x + room.half, "in the window").toBeLessThanOrEqual(wide);
    expect(at.y + 17, "above the line").toBeLessThanOrEqual(tall + 6);
    // The lowest covers stand on the edge.
    expect(r - Math.hypot(at.x - x, at.y - y), "below the covers").toBeGreaterThan(20);
    for (const word of round.words) {
      const size = round.wordSpot(word.at).size;
      const half = play.glass.measure(word.text, size) / 2;
      if (half > room.word + 1) throw new Error(`"${word.text}" reaches ${Math.round(half - room.word)} pixels into the place of the die`);
    }
    expect(room.die - room.word).toBeCloseTo(BESIDE * s);
    expect(room.die + 25 * s * 3.24, "the eye beside the die").toBeLessThan(room.aside - room.half);
  });
});
