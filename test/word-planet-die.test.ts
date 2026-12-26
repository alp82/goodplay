import { beforeEach, describe, expect, test, vi } from "vitest";
import { COLUMNS, OPEN, WALL, WHEELS } from "../app/word-planet/groups.ts";
import { Lot } from "../app/word-planet/lot.ts";
import { Approach } from "../app/word-planet/approach.ts";
import { Levels } from "../app/word-planet/levels.ts";
import { Moments } from "../app/word-planet/moments.ts";
import type { Parts } from "../app/word-planet/parts.ts";
import { besideDie } from "../app/word-planet/draw-titles.ts";
import { DiePlace } from "../app/word-planet/place-die.ts";
import { overFirstRow, type Play, smooth } from "../app/word-planet/play.ts";
import { Round } from "../app/word-planet/round.ts";
import { Seam } from "../app/word-planet/seam.ts";
import { Side } from "../app/word-planet/side.ts";
import { Spin } from "../app/word-planet/spin.ts";
import { Turning } from "../app/word-planet/turning.ts";
import { Travel } from "../app/word-planet/travel.ts";
import { ROUND_OF_WORDS, wordAt } from "../app/word-planet/words.ts";

describe("a seam between two parts of the round", () => {
  const seam = new Seam(100);
  beforeEach(() => {
    seam.isOn = false;
  });
  test("without one every word stands where it is, on the round that is closest", () => {
    expect([seam.placeOf(7, 5), seam.placeOf(7, 98), seam.offAt(40)]).toEqual([7, 107, 0]);
  });
  test("behind it other words follow, and each says where it stands now", () => {
    seam.join(11.5, 1, 40);
    expect([seam.offAt(11), seam.offAt(12), seam.beyond(10), seam.beyond(13)]).toEqual([0, 40, 12, 11]);
    expect([seam.placeOf(11, 10), seam.placeOf(52, 10), seam.placeOf(60, 10)]).toEqual([11, 12, 20]);
  });
  test("the same the other way around", () => {
    seam.join(-1.5, -1, -40);
    expect([seam.offAt(-1), seam.offAt(-2), seam.placeOf(58, 0), seam.placeOf(99, 0)]).toEqual([0, -40, -2, -1]);
  });
  test("a word that the seam leaves out still stands somewhere, but not in sight", () => {
    seam.join(11.5, 1, 40);
    expect(Math.abs(seam.placeOf(12, 11) - 11)).toBeGreaterThan(50);
  });
});

test("a press nearer means the next place at once, also while it still holds the way itself", () => {
  const zoom = new Levels(OPEN, { stops: [0, 3, WHEELS, OPEN, WALL], ways: [1, 1, 1, 0.68] });
  zoom.push(1, { now: 0, gap: 9999, isOn: false, isPress: true });
  expect([zoom.to === WALL, zoom.due]).toEqual([false, WALL]);
  zoom.push(-1, { now: 20, gap: 9999, isOn: false });
  expect(zoom.due).toBe(WHEELS);
});

/** The planet before the wall of a word, with a window but without a picture. */
function wallOf(kind: "computer" | "phone") {
  const isPhone = kind === "phone";
  const [wide, tall] = isPhone ? [412, 700] : [1440, 780];
  const play = {
    book: { left: () => ROUND_OF_WORDS, count: () => 100, best: () => [] },
    glass: { measure: (text: string, size: number) => text.length * size * 0.55, soon: () => {} },
    moments: new Moments(), wide, tall, deep: tall + 100, free: tall + 10, over: 0, isPhone, calm: false, pointer: null, label: () => {}, put: () => {}, say: () => {}, travel: new Travel(false),
  } as unknown as Play;
  const start = wordAt("feel.tension")!.at;
  const round = isPhone ? new Side(play, start) : new Round(play, start);
  const spin = new Spin(play, round);
  round.jumps(WALL);
  let now = 0;
  return {
    round, spin, start,
    throws: () => spin.throw(now, { isWall: true }),
    /** One picture. Gives the words in sight, and how far each is from the middle, in pixels. */
    goes(level: number = WALL, since = 1000 / 60, isWall = level === WALL) {
      now += since;
      if (level !== round.look.z) round.settle(round.at(level));
      round.wheel.tick(now);
      spin.tick(now, since, isWall);
      round.tick();
      const middle = Math.round(round.wheel.at);
      return new Map([-1, 0, 1].map((by) => round.wordAt(middle + by)).map((k) => [k, round.turnOf(k) * round.look.r] as const).filter(([, away]) => Math.abs(away) < round.play.wide / 2 + round.tower.half));
    },
  };
}
/** How far the words that both pictures have went between them, and how many of the first ones that stood well in sight are gone. */
function between(before: Map<number, number>, after: Map<number, number>) {
  const both = [...before].flatMap(([k, away]) => (after.has(k) ? [after.get(k)! - away] : []));
  return { both, most: Math.max(...both.map(Math.abs)) };
}

describe.each(["computer", "phone"] as const)("the die before a wall, on a %s", (kind) => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
    return () => vi.unstubAllGlobals();
  });

  test("brings another word there, past a few walls and without a jump", () => {
    const { round, throws, goes, start, spin } = wallOf(kind);
    const aim = throws()[0]!;
    expect(aim).not.toBe(start);
    let before = goes();
    const passed = new Set<number>(before.keys());
    for (let k = 0; k < 240; k += 1) {
      const after = goes();
      const { both, most } = between(before, after);
      // There is always a wall that both pictures have, and all of them go the same way.
      expect(both.length).toBeGreaterThan(0);
      expect(most).toBeLessThan(round.play.wide * 0.4);
      expect(Math.max(...both) - Math.min(...both)).toBeLessThan(1);
      for (const own of after.keys()) passed.add(own);
      before = after;
    }
    expect([round.center, Number.isInteger(round.wheel.at), spin.isRunning, round.seam.isOn]).toEqual([aim, true, false, false]);
    expect(passed.size).toBeGreaterThan(3);
    // All words stand where they belong again.
    expect(round.wrap(round.wheel.at)).toBe(aim);
  });

  test("thrown five times quickly it goes on each time from where it is, and ends at the last word", () => {
    const { round, throws, goes, spin } = wallOf(kind);
    const areas: string[] = [];
    let [aim, before] = [-1, goes()];
    for (let k = 0; k < 330; k += 1) {
      if ([0, 4, 15, 21, 60].includes(k)) {
        aim = throws()[0]!;
        areas.push(round.words[aim]!.area);
      }
      const after = goes();
      expect(between(before, after).most).toBeLessThan(round.play.wide * 0.6);
      before = after;
    }
    expect([round.center, spin.isRunning]).toEqual([aim, false]);
    expect(new Set(areas).size).toBe(5);
  });

  test("a hand stops it between two words, and both stay", () => {
    const { round, throws, goes, spin } = wallOf(kind);
    throws();
    let before = goes();
    for (let k = 0; k < 14; k += 1) before = goes();
    expect(spin.stop(0)).toBe(true);
    for (let k = 0; k < 20; k += 1) {
      const after = goes();
      expect(between(before, after).most).toBeLessThan(1);
      before = after;
    }
    expect(round.words[round.center]).toBeDefined();
  });

  test("whoever goes away from the wall meanwhile comes to the same word", () => {
    for (const first of [3, 12, 26, 34, 40, 70]) {
      const { round, throws, goes } = wallOf(kind);
      const aim = throws()[0]!;
      for (let k = 0; k < first; k += 1) goes();
      for (let k = 0; k < 30; k += 1) goes(WALL - ((WALL - WHEELS) * k) / 30);
      for (let k = 0; k < 200; k += 1) goes(WHEELS);
      expect([round.center, round.seam.isOn]).toEqual([aim, false]);
    }
  });

  test.each([-5, -4, -3, 3, 4, 5])("a word that stands %i walls further on by itself needs no seam, and stays when somebody goes", (far) => {
    const draw = vi.spyOn(Lot.prototype, "draw");
    for (let n = 0; n < 36; n += 1) {
      const { round, throws, goes, start, spin } = wallOf(kind);
      const aim = round.wrap(start + far);
      draw.mockReturnValue(aim);
      throws();
      for (let k = 0; k < [20, 150, 190][n % 3]!; k += 1) goes();
      const there = new Set<number>();
      for (let k = 0; k < 260; k += 1) {
        goes(Math.max(WHEELS, WALL - k / 10), 1000 / 60, false);
        if (!spin.isOnWay) there.add(round.goal);
      }
      expect([...there, spin.isRunning, round.seam.isOn]).toEqual([aim, false, false]);
    }
    draw.mockRestore();
  });

  test("on a computer that takes long for each picture they come to it as well, whenever they go", () => {
    const wrong: string[] = [];
    /** Throws at these moments and goes away at that one, with so many milliseconds for each picture. `comes` is for how long the wall still comes nearer. */
    const ends = (since: number, moments: number[], { leaves, comes }: { leaves: number; comes: number }) => {
      const { round, throws, goes, spin } = wallOf(kind);
      const left = moments.filter((at) => at < leaves);
      let aim = round.center;
      for (let now = 0, step = since; now < leaves + 9000; now += step) {
        // One picture takes four times as long as another one.
        step = since * (0.4 + Math.random() * 1.2);
        while (left.length > 0 && left[0]! <= now) {
          left.shift();
          aim = throws()[0]!;
        }
        const z = Math.min(comes > now ? OPEN + (now / comes) * (WALL - OPEN) : WALL, now > leaves ? WALL - Math.min(1, (now - leaves) / 600) * (WALL - OPEN) : WALL);
        goes(z, step, now <= leaves);
        // As soon as it is there, it is that one that opens, and it stays.
        if (!spin.isOnWay && round.goal !== aim) wrong.push(`${since} ${moments.join("+")} ${leaves} ${comes}: ${round.words[round.goal]!.text}, not ${round.words[aim]!.text}, at ${now}`);
      }
      if (round.center !== aim || spin.isRunning || round.seam.isOn) wrong.push(`${since} ${moments.join("+")} ${leaves} ${comes}: ends at ${round.words[round.center]!.text}, not ${round.words[aim]!.text}`);
    };
    for (const since of [60, 170, 420, 900]) for (const moments of [[0], [0, 1, 2], [0, 700, 1400], [0, 900, 901]]) for (let leaves = 5; leaves < 5000; leaves += 290) for (const comes of [0, 1150]) ends(since, moments, { leaves, comes });
    expect(wrong).toEqual([]);
  });
});

/** The planet from some height, with everything that a hand and the die need. */
function handsOn(kind: "computer" | "phone", from: number, calm = false) {
  const { round, spin } = wallOf(kind);
  const { play } = round;
  const side = round instanceof Side ? round : null;
  Object.assign(play, { hints: { did: () => {} }, calm, blink: () => {} });
  round.jumps(from);
  const walls = { passes: () => {}, comesBack: () => {} } as unknown as Parts["walls"];
  const approach = new Approach({ play, round, side, spin, walls }, from);
  const turning = new Turning({ play, round, spin, walls, approach, side, sky: { opened: { isIn: false, m: 0 } } } as unknown as Parts);
  return {
    round, spin, approach, turning,
    goes(now: number, since: number) {
      // A picture never moves anything further than this, however long it took.
      approach.tick(now, Math.min(50, since), false);
      round.settle(round.at(approach.zoom.at));
      if (approach.zoom.isMoving) round.keep();
      else if (round.isHolding) round.stops(now);
      round.wheel.tick(now);
      spin.tick(now, Math.min(50, since), approach.zoom.to === WALL);
      turning.tick(now);
      round.tick();
      round.follows(since);
    },
  };
}

describe.each(["computer", "phone"] as const)("the die on the whole planet, on a %s", (kind) => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {} });
    return () => vi.unstubAllGlobals();
  });
  /** Throws at these pictures, and gives where the wheels stood in each and how near it was. */
  const thrown = (from: number, moments = [0], { calm = false, each = 1000 / 60 } = {}) => {
    const own = handsOn(kind, from, calm);
    const seen: { turn: number; z: number; pitch: number }[] = [];
    let aim: number | null = null;
    for (let k = 0; k < 440; k += 1) {
      if (moments.includes(k)) own.turning.throw(k * each);
      aim = own.round.thrown ?? aim;
      own.goes((k + 1) * each, each);
      seen.push({ turn: own.round.unit(own.round.wheel.at), z: own.approach.zoom.at, pitch: own.round.pitch });
    }
    return { ...own, aim, seen };
  };

  test("turns it and brings one level nearer, in one movement that ends before its word", () => {
    for (let n = 0; n < 12; n += 1) {
      const { round, spin, approach, aim, seen } = thrown(0);
      expect([approach.zoom.at, round.center, Number.isInteger(round.wheel.at), spin.isRunning]).toEqual([COLUMNS, aim, true, false]);
      // Both come to rest at about the same time, and nothing jumps on the way.
      const stands = (is: (one: (typeof seen)[number], last: (typeof seen)[number]) => boolean) => seen.findIndex((one) => is(one, seen.at(-1)!)) / 60;
      expect(Math.abs(stands(({ z }) => z > COLUMNS * 0.98) - stands(({ turn, pitch }, last) => Math.abs(turn - last.turn) * pitch < 12))).toBeLessThan(0.8);
      const steps = seen.slice(1).map(({ turn, pitch }, k) => Math.abs(turn - seen[k]!.turn) * pitch);
      expect(Math.max(...steps.slice(1).map((step, k) => Math.abs(step - steps[k]!)))).toBeLessThan(round.play.wide * 0.05);
    }
  });
  test("thrown again on the way it goes on from there, and comes to the columns of the last word", () => {
    const { round, approach, aim } = thrown(0, [0, 12, 40, 95]);
    expect([approach.zoom.at, round.center]).toEqual([COLUMNS, aim]);
  });
  test("on a computer that takes long for each picture as well, and without movement", () => {
    for (const how of [{ each: 400 }, { calm: true }]) {
      const { round, approach, aim } = thrown(0, [0], how);
      expect([approach.zoom.at, round.center]).toEqual([COLUMNS, aim]);
    }
  });
  test("a hand stops it where it is, and one that goes out again stays out", () => {
    const { turning, spin, approach, round, goes } = handsOn(kind, 0);
    turning.throw(0);
    let now = 0;
    const pictures = (many: number) => Array.from({ length: many }, () => goes((now += 16), 16));
    pictures(30);
    expect(spin.stop(now)).toBe(true);
    const at = round.wheel.at;
    pictures(400);
    expect([approach.zoom.at, Math.abs(round.wheel.at - at) < 0.01]).toEqual([COLUMNS, true]);
    approach.put(0);
    turning.throw(now);
    pictures(30);
    approach.asks(-1, false, null, now);
    pictures(400);
    expect([approach.zoom.at, spin.isRunning]).toEqual([0, false]);
  });
  test.each([COLUMNS, WHEELS])("nearer it only turns, from %i", (from) => {
    const { round, approach, aim } = thrown(from);
    expect([approach.zoom.at, round.center]).toEqual([from, aim]);
  });
});

describe.each(["computer", "phone"] as const)("out of the wall that the die has brought, on a %s", (kind) => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {} });
    return () => vi.unstubAllGlobals();
  });
  /** Nearer from the words or from further out until the wall is asked for, with so many milliseconds for each picture, then the die, and out as soon as its word is there. */
  const leadsTo = (each: number, key: (approach: Approach, now: number) => void, from: number = WHEELS) => {
    const { approach, turning, spin, round, goes } = handsOn(kind, from);
    let now = 0;
    const next = (since: number) => goes((now += since), since);
    while (approach.zoom.to !== WALL) {
      approach.asks(1, false, null, now, true);
      next(each);
    }
    turning.throw(now);
    while (spin.isOnWay) next(each);
    const word = round.goal;
    key(approach, now);
    for (let k = 0; k < 400; k += 1) next(16);
    return { level: approach.zoom.at, isSame: round.center === word };
  };

  test.each([16, 100, 250, 500, 900])("one press leads to its tower, also with a picture every %i milliseconds", (each) => {
    expect(leadsTo(each, (approach, now) => approach.back(now))).toEqual({ level: OPEN, isSame: true });
    expect(leadsTo(each, (approach, now) => approach.asks(-1, false, null, now, true))).toEqual({ level: OPEN, isSame: true });
  });
  // Which word it is, and how it swings, is up to chance.
  test.each([16, 100, 250, 500, 900])("also when the wheels weren't quite there yet at the throw, with a picture every %i milliseconds", (each) => {
    for (let n = 0; n < 12; n += 1) expect(leadsTo(each, (approach, now) => approach.back(now), COLUMNS)).toEqual({ level: OPEN, isSame: true });
  });
  test("two presses lead to the words", () => {
    expect(leadsTo(500, (approach, now) => [0, 1].forEach(() => approach.back(now)))).toEqual({ level: WHEELS, isSame: true });
  });
});

describe("above a line of two rows", () => {
  const LINE = { one: 10, two: -28 };
  /** The die in a window of that size, once it rests. `goes` draws so many pictures more, and gives how high it is in each. */
  function dieIn(wide: number, tall: number, level: number, line: keyof typeof LINE) {
    const play = {
      book: { left: () => ROUND_OF_WORDS, count: () => 100, best: () => [] },
      glass: { measure: (text: string, size: number) => text.length * size * 0.62, soon: () => {} },
      moments: new Moments(), wide, tall, deep: tall + 100, free: tall + LINE[line], isPhone: false, calm: false, pointer: null, label: () => {}, put: () => {}, say: () => {}, travel: new Travel(false),
    } as unknown as Play;
    play.over = overFirstRow(play);
    const round = new Round(play, 0);
    round.jumps(level);
    const spin = new Spin(play, round);
    const parts = { play, round, side: null, spin, approach: { zoom: { at: level } }, sky: { opened: { m: 0, foot: null } } } as unknown as Parts;
    const place = new DiePlace();
    const goes = (pictures: number) => Array.from({ length: pictures }, () => (place.put(parts, 1000 / 60), spin.die.y));
    goes(1);
    return { play, round, die: spin.die, goes };
  }
  const windows = [900, 1024, 1100, 1280].flatMap((wide) => [460, 500, 600, 660, 780].map((tall) => [wide, tall] as const));

  test.each(windows)("in a window of %i by %i the die and the eye stay free at every step", (wide, tall) => {
    for (const level of [0, COLUMNS, WHEELS, OPEN, WALL]) {
      const { die, play } = dieIn(wide, tall, level, "two");
      expect(die.y + die.r * 1.2, `At ${level}`).toBeLessThan(play.free);
    }
  });

  test("a name of an area is gone where the die lies on it, and all there beside it", () => {
    const [name, die] = [{ half: 40, size: 14 }, { x: 512, y: 600, r: 14 }];
    const at = (x: number, y: number) => besideDie({ x, y }, name, die);
    expect([at(512, 600), at(480, 590)]).toEqual([0, 0]);
    expect([at(512, 570), at(440, 600)]).toEqual([1, 1]);
  });

  test("it goes up softly when the line gets another row, and down again when it loses it", () => {
    const { play, goes } = dieIn(1024, 660, WALL, "one");
    const [before] = goes(1);
    for (const line of ["two", "one"] as const) {
      const from = goes(1)[0]!;
      play.free = play.tall + LINE[line];
      const way = [from, ...goes(90)];
      const steps = way.slice(1).map((y, k) => Math.abs(y - way[k]!));
      expect(Math.max(...steps)).toBeLessThan(6);
      expect(Math.abs(way.at(-1)! - from)).toBeGreaterThan(8);
    }
    expect(goes(1)[0]).toBeCloseTo(before!, 0);
  });

  test("a line of one row leaves it where it always was", () => {
    const moved = windows.flatMap(([wide, tall]) => [WHEELS, OPEN].filter((level) => {
      const { die, round: { look: { s } } } = dieIn(wide, tall, level, "one");
      const low = level === OPEN ? 1 - smooth(0.85, 1.2, s) : 0;
      return Math.abs(die.x - wide / 2) > 0.5 || Math.abs(die.y - (tall - (40 - 15 * low) * s)) > 0.5;
    }));
    expect(moved).toEqual([]);
  });
});
