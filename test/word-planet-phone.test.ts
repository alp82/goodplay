import { Travel } from "../app/word-planet/travel.ts";
import { ROUND_OF_WORDS } from "../app/word-planet/words.ts";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { Approach } from "../app/word-planet/approach.ts";
import { Cast, LIGHT } from "../app/word-planet/effects/signs/cast.ts";
import { SHEETS, type Picture } from "../app/word-planet/effects/signs/sheets.ts";
import { SideSign } from "../app/word-planet/effects/signs/side-sign.ts";
import { Moving } from "../app/word-planet/effects/moving.ts";
import { COLUMNS, OPEN, WALL, WHEELS } from "../app/word-planet/groups.ts";
import { Levels } from "../app/word-planet/levels.ts";
import type { Label, Sight } from "../app/word-planet/moments.ts";
import { Letters, type LettersFile } from "../app/word-planet/paint/letters.ts";
import { Loop } from "../app/word-planet/loop.ts";
import { rowsFor } from "../app/word-planet/phone/order.ts";
import { type Place, wordOf } from "../app/word-planet/phone/place.ts";
import type { Play } from "../app/word-planet/play.ts";
import type { Parts } from "../app/word-planet/parts.ts";
import { Side } from "../app/word-planet/side.ts";
import { HEAD } from "../app/word-planet/sizes.ts";
import { Wheel } from "../app/word-planet/wheel.ts";

const letters = new Letters(JSON.parse(readFileSync("app/word-planet/letters.json", "utf8")) as LettersFile);
/** The windows of phones, without what the page has at the bottom: 122 pixels for the line, its filters and the links. */
const WINDOWS = [[360, 518], [372, 578], [390, 542], [390, 722], [412, 793]] as const;

/** The planet of a phone with the real letters, but without a picture. Every word has games of its own, as many as `count` says. */
function phoneOf([wide, tall]: readonly [number, number], count = 100) {
  const drawn: { name: string; x: number; y: number }[] = [];
  const covers: Sight["covers"][number][] = [];
  const labels: Label[] = [];
  const play = {
    book: { left: () => ROUND_OF_WORDS, count: () => count, best: (at: number) => Array.from({ length: Math.min(18, count) }, (_, k) => at * 20 + k) },
    glass: { measure: (text: string, size: number) => letters.measure(text, size), soon: () => {}, shape: () => {}, say: (name: string, x: number, y: number) => drawn.push({ name, x, y }) },
    secrets: { ofWord: () => 0, of: () => 0 },
    wide, tall, deep: tall + 122, free: tall + 10, over: 0, isPhone: true, calm: false, pointer: null, label: (label: Label) => labels.push(label), put: (game: number, x: number, y: number, w: number) => covers.push({ game, x, y, w }),
    say: (_: unknown, name: string, x: number, y: number) => drawn.push({ name, x, y }), travel: new Travel(false), hints: { of: () => 0 },
  } as unknown as Play;
  const side = new Side(play, 0);
  /** One picture from a height. */
  const goes = (z: number) => {
    side.settle(side.at(z));
    side.keep();
    side.tick();
    side.follows(16);
    for (const list of [drawn, covers, labels]) list.length = 0;
    side.drawCovers(0, 16);
    side.drawNames(16);
    return drawn;
  };
  const jumps = (z: number, at: number) => {
    side.wheel.put(at);
    side.jumps(z);
    goes(z);
  };
  return { side, goes, jumps, covers, labels };
}
/** Where a name ends at its right, however it is turned. */
const endOf = (side: Side, text: string, { x, size, turn, stack = 0 }: Place) => x + side.frame.width(text, size, Math.round(stack)) * Math.cos(turn);

test.each(WINDOWS)("on a phone of %i by %i a wall goes round without an empty window or a game that is there twice, and a few games are all there", (...size) => {
  for (const many of [1, 2, 3, 5, 7, 9, 10, 12, 15, 16, 40, 240]) {
    const { side, jumps, covers } = phoneOf(size, many);
    const games = Array.from({ length: many }, (_, game) => game);
    const loop = new Loop();
    loop.lays(side.hall(many));
    const wheel = new Wheel(0, [loop]);
    side.rolled = () => ({ games, wheel, loop });
    const seen = new Set<number>();
    const [ceil, ground] = [side.ceil, side.ceil + side.wall.hall(1).room! * side.wall.down];
    for (let roll = 0; roll <= (loop.isStill ? 0 : 2 * loop.many); roll += 0.23) {
      wheel.put(roll);
      jumps(WALL, 700);
      const drawn = covers.map(({ game }) => game);
      expect(new Set(drawn).size, `${many} games at ${roll}`).toBe(drawn.length);
      // Whole ones, between the page's head and the ground. One gap at most takes the room of some.
      expect(covers.filter(({ y, w }) => y > ceil && y < ground && w > 0).length, `${many} games at ${roll}`).toBeGreaterThanOrEqual(1);
      for (const game of drawn) seen.add(game);
      if (!loop.isStill) continue;
      const [ys, middle] = [covers.map(({ y }) => y), (ceil + ground) / 2];
      expect((Math.min(...ys) + Math.max(...ys)) / 2, "They stand in the middle").toBeCloseTo(middle, 0);
    }
    expect(seen.size, "Each of them comes past").toBe(many);
  }
});

describe.each(WINDOWS)("a phone of %i by %i", (...size) => {
  const { side, jumps, covers, labels } = phoneOf(size);
  const { frame, n, blocks, words } = side;
  const { ceil, floor } = frame;

  test("shows every group of an area at once in the fan, and a press on its name means it", () => {
    for (const { from, to } of frame.areas) {
      jumps(COLUMNS, side.first(blocks[from]!.land));
      for (let g = from; g < to; g += 1) {
        const own = side.fan.name(g);
        expect(own.seen, blocks[g]!.land.name).toBeGreaterThan(0.95);
        const [x, y] = [own.x + 24 * Math.cos(own.turn), own.y + 24 * Math.sin(own.turn)];
        expect(y > ceil && y < floor, `${blocks[g]!.land.name} stands in the window, at ${y}`).toBe(true);
        expect(side.under({ x, y })).toEqual({ what: "land", land: g });
      }
    }
  });
  test("begins a group with its name where that stays, its first words below it, and nothing of the group before", () => {
    for (const [g, { land }] of blocks.entries()) {
      jumps(WHEELS, side.first(land));
      const [own, before] = [side.group.name(g), side.group.name(frame.wrapLand(g - 1))];
      expect(own.seen, land.name).toBeGreaterThan(0.95);
      expect(side.group.word(land.from).seen, words[land.from]!.text).toBeGreaterThan(0.85);
      // A group of a few words begins further down, and there the end of the one before it stands above it with its name.
      const isGone = before.seen < 0.02;
      const isAtTop = isGone && Math.abs(own.y - ceil - 20 * frame.s) < 0.5;
      const isShort = side.first(land) === land.to - 1;
      const isBelow = isGone || (before.seen > 0.95 && own.y - before.y > 60);
      expect(isAtTop || (isShort && isBelow), `${land.name} at ${own.y}, and ${blocks[frame.wrapLand(g - 1)]!.land.name} at ${before.y}, as clear as ${before.seen}`).toBe(true);
    }
  });
  test("lets a thumb reach every word, and a press on it means that word", () => {
    for (let k = 0; k < n; k += 1) {
      jumps(WHEELS, k);
      const { x, y } = side.wordSpot(k);
      expect(side.group.word(k).seen).toBeGreaterThan(0.85);
      expect(side.under({ x, y }), words[k]!.text).toEqual({ what: "word", k });
    }
  });
  /** The sign that stands there after half a second, in the window's pixels and without its light, and every word and name below it. */
  const signAt = (k: number, ratio: number) => {
    jumps(WHEELS, k);
    const { land } = blocks[side.landAt[k]!]!;
    const pictures: Picture[] = [];
    const cast = new Cast({ has: () => true, put: (picture) => pictures.push(picture) });
    const [moving, sign, { look }] = [new Moving(), new SideSign(cast), side];
    const sight = { since: 16, glass: { ratio }, wide: size[0], tall: size[1], isPhone: true, calm: false, scale: look.s, z: WHEELS, to: WHEELS, inMoon: 0, at: 0, pitch: 40, ground: look, die: { x: 0, y: 2000 }, group: land.name, covers, labels, sky: () => ({ from: HEAD, to: ceil }) } as unknown as Sight;
    for (let picture = 0; picture < 30; picture += 1) {
      pictures.length = 0;
      moving.tick(sight);
      sign.tick(sight, moving);
      cast.tick(sight, 0);
    }
    const [own] = pictures;
    if (!own) return null;
    const [sheet, { cell }] = [SHEETS[own.name]!, own];
    const [left, top] = [own.x - (sheet.x - LIGHT) * cell, own.y - (sheet.y - LIGHT) * cell];
    const [right, low] = [left + (sheet.w - 2 * LIGHT) * cell, top + (sheet.h - 2 * LIGHT) * cell];
    // A name is as long and as tilted as it stands there, so each part of it is looked at.
    const hits = labels.filter(({ what, x, y, half, size: high, turn, seen }) => what !== "area" && seen > 0.2 && Array.from({ length: 41 }, (_, part) => half * (part / 20 - 1))
      .some((along) => x + along * Math.cos(turn) > left && x + along * Math.cos(turn) < right && Math.abs(y + along * Math.sin(turn) - (top + low) / 2) < (low - top) / 2 + high * 0.4)).map(({ text }) => `${text} below that of ${land.name}`);
    return { left, top, right, low, hits };
  };
  test.each([2, 2.625, 3])("has the sign of nearly every group beside its name, on no word and no cover, with %f pixels of the screen in one", (ratio) => {
    const without: string[] = [];
    for (const { land } of blocks) {
      const own = signAt(side.first(land), ratio);
      if (!own) {
        without.push(land.name);
        continue;
      }
      expect(own.hits).toEqual([]);
      const name = labels.find(({ what, text }) => what === "group" && text === land.name)!;
      expect(own.left, land.name).toBeGreaterThan(name.x + name.half);
      expect(own.top).toBeGreaterThanOrEqual(HEAD - 0.5);
      const beside = covers.filter(({ y }) => y < own.low).map(({ x, w }) => x - w / 2);
      expect(own.right - (own.right - own.left) * 0.05, land.name).toBeLessThanOrEqual(Math.min(...beside));
    }
    expect(without.length, without.join()).toBeLessThanOrEqual(3);
  });
  test("has no sign on a word or a name, wherever the wheel rests", () => {
    const all = Array.from({ length: Math.ceil(n / 5) }, (_, at) => signAt(at * 5, 2));
    expect(all.flatMap((own) => own?.hits ?? [])).toEqual([]);
    expect(all.filter(Boolean).length / all.length).toBeGreaterThan(0.5);
  });
  test("has room for every name, wherever it goes", () => {
    const wrong: string[] = [];
    const fits = (text: string, own: Place, { to, least }: { to: number; least: number }) => {
      const end = endOf(side, text, own);
      if (own.x < 8 || end > to + 0.5 || own.size < least * frame.s) wrong.push(`${text}: ${own.x.toFixed()} to ${end.toFixed()} of ${to.toFixed()}, ${(own.size / frame.s).toFixed(1)}`);
    };
    for (let k = 0; k < n; k += 1) {
      const { text } = words[k]!;
      jumps(WHEELS, k);
      fits(text, side.group.word(k), { to: side.group.cover(k, 0).x - side.group.cover(k, 0).size / 2, least: 12 });
      jumps(OPEN, k);
      fits(text, side.one.word(k), { to: side.one.ball().x + side.one.ball().r, least: 12 });
      jumps(WALL, k);
      fits(text, side.wall.word(k), { to: side.play.wide - 70 * frame.s - 25 * frame.s, least: 13 });
    }
    for (const [g, { land }] of blocks.entries()) {
      jumps(COLUMNS, side.first(land));
      const own = side.fan.covers().filter((key) => frame.g(wordOf(key)) === g).map((key) => side.fan.cover(wordOf(key), 0)).filter(({ seen }) => seen > 0.5);
      expect(own.length, `${land.name} has covers`).toBeGreaterThanOrEqual(2);
      const name = side.fan.name(g);
      const first = Math.min(...own.map(({ x, y, size: w }) => Math.hypot(x - side.fan.ball().x, y - side.fan.ball().y) - w / 2));
      expect(Math.hypot(name.x - side.fan.ball().x, name.y - side.fan.ball().y) + frame.width(land.name, name.size), land.name).toBeLessThan(first);
    }
    expect(wrong).toEqual([]);
  });
});

describe("on the way between two steps", () => {
  const between = [[COLUMNS, WHEELS], [WHEELS, OPEN], [OPEN, WALL]] as const;
  test.each(between)("from %i to %i nothing jumps, and whoever turns round midway finds everything where it was", (from, to) => {
    const { side, goes, jumps } = phoneOf([390, 722]);
    const k = side.first(side.blocks[20]!.land);
    jumps(from, k);
    const spots = () => new Map(side.steps.flatMap((step) => step.words()).map((own) => [own, side.wordSpot(own)]));
    const start = spots();
    side.leads(side.meantAt({ x: 200, y: 420 }, side.goal), 1);
    const way = Array.from({ length: 31 }, (_, t) => from + ((to - from) * t) / 30);
    let before = start;
    let far = 0;
    const seen = (own: number) => side.steps.some((step) => step.word(own).seen > 0.3);
    for (const z of [...way.slice(0, 22), ...way.slice(0, 21).toReversed()]) {
      goes(z);
      const now = spots();
      for (const [own, { x, y }] of now) {
        const was = before.get(own);
        if (was && seen(own) && y > 0 && y < 722) far = Math.max(far, Math.hypot(x - was.x, y - was.y));
      }
      before = now;
    }
    expect(far, "pixels in one picture").toBeLessThan(90);
    side.turnsBack();
    goes(from);
    side.stops(0);
    goes(from);
    const moved = [...spots()].filter(([own, { x, y }]) => {
      const was = start.get(own);
      return was && was.y > 0 && was.y < 722 && Math.hypot(x - was.x, y - was.y) >= 1;
    });
    expect(moved).toEqual([]);
  });

  test("two games beside an open word stay beside each other on its wall, and the third column is new", () => {
    for (const count of [1, 2, 3, 5, 8, 11, 100]) for (const rows of [3, 4, 5]) {
      const own = rowsFor(rows, count);
      const all = Array.from({ length: Math.min(60, count) }, (_, game) => own.placeOf(game));
      expect(new Set(all.map(({ row, column }) => `${row}/${column}`)).size, "Each has a place of its own").toBe(all.length);
      for (const [game, { row, column }] of all.entries()) expect(own.gameAt(row, column)).toBe(game);
      for (const [game, { column }] of all.slice(0, own.kept * 2).entries()) expect(column).toBe(game % 2);
    }
  });
});

/** One picture of the way, as the planet itself makes them. */
function goesOn(side: Side, approach: Approach, now: number): void {
  approach.tick(now, 16, false);
  side.settle(side.at(approach.zoom.at));
  if (approach.zoom.isMoving) side.keep();
  else if (side.isHolding) side.stops(now);
  side.wheel.tick(now);
  side.tick();
  side.follows(16);
}
test("whoever turns round on a phone, however soon, is where they were", () => {
  const { side } = phoneOf([390, 722]);
  const [hears, still] = [{ hints: { did: () => {} }, moments: { tell: () => {} }, blink: () => {} }, { isRunning: false, stop: () => {}, comesBack: () => {} }];
  const play = Object.assign(side.play, hears) as unknown as Play;
  const parts = { play, round: side, side, spin: still, walls: still } as unknown as Parts;
  const wrong: string[] = [];
  const all = [100, 900].flatMap((start) => [180, 420].flatMap((y) => [1, 3, 12, 25, 60].flatMap((pictures) => [true, false].map((isRested) => ({ start, y, pictures, isRested })))));
  for (const { start, y, pictures, isRested } of all) {
    side.loose();
    side.wheel.put(start);
    side.jumps(0);
    const approach = new Approach(parts, 0);
    const [{ zoom }, at] = [approach, { x: 200, y }];
    let now = 1000;
    const goes = (many: number) => {
      for (let k = 0; k < many; k += 1) goesOn(side, approach, (now += 16));
    };
    goes(5);
    for (const step of [0, COLUMNS, WHEELS, OPEN]) {
      // Or so near that it looks like being there, which is when most people go on.
      const isThere = () => !isRested && Math.abs(zoom.at - step) < 0.03;
      for (let k = 0; k < 300 && !isThere(); k += 1) goes(1);
      const was = side.steps[side.leaves(1)]!.at;
      approach.asks(1, false, at, now);
      goes(pictures);
      approach.asks(-1, false, at, now);
      goes(300);
      // Before the whole planet a few words more or less are nothing that anybody sees.
      if (zoom.at !== step || Math.abs(side.wheel.at - was) > (step === 0 ? 4 : 0.6)) wrong.push(`${start} ${y} ${pictures}: from ${step} at ${was} to ${zoom.at} at ${side.wheel.at}`);
      approach.asks(1, false, at, now);
    }
  }
  expect(wrong).toEqual([]);
});

describe("a wheel of a mouse in a narrow window", () => {
  const ways = [1.2, 1, 1, 0.68];
  /** The step where it rests after two turns, so many milliseconds apart. */
  const after = (gap: number, second: 1 | -1) => {
    const levels = new Levels(0, { stops: [0, 3, 5, 6, 8], isEven: true, ways });
    let now = 0;
    const waits = (long: number) => {
      for (const until = now + long; now < until; now += 16) levels.tick(now, 16);
    };
    levels.push(1, { now, gap: 9999, isOn: false });
    waits(gap);
    levels.push(second, { now, gap, isOn: false });
    waits(6000);
    return levels.level;
  };
  test("never falls back: a second turn means the next step from halfway on", () => {
    expect([1100, 1500, 1700, 1900, 2200, 2400, 2600, 2800, 4000].map((gap) => after(gap, 1))).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2]);
  });
  test("leads back where somebody turns round", () => {
    expect([300, 600, 900, 2600].map((gap) => after(gap, -1))).toEqual([0, 0, 0, 0]);
  });
});

describe("a thumb on the marks at the edge of a phone", () => {
  /** Goes from one height to another in so many milliseconds, a step with each picture, and stays there for a while. */
  function marksOf(size: readonly [number, number]) {
    const { marks } = phoneOf(size).side;
    marks.lay();
    let clock = 0;
    const lit = { lit: 0, area: 0 };
    const swipe = (from: number, to: number, long: number, { rests = 0, step = 1000 / 60 } = {}) => {
      clock += 5000;
      marks.take(from, clock);
      for (let t = step; t < long + step; t += step) {
        const part = Math.min(1, t / long);
        marks.move(from + (to - from) * part, clock + part * long);
        marks.tick(clock + part * long, step, lit);
      }
      for (let t = step; t <= rests; t += step) marks.tick(clock + long + t, step, lit);
      const read = marks.chosen;
      return { read, opens: marks.leave(clock + long + rests + 2) };
    };
    /** The group whose mark is nearest to a height. */
    const markAt = (y: number) => {
      marks.take(y, 0);
      return marks.at;
    };
    return { swipe, markAt };
  }

  test.each(WINDOWS)("opens the group where a quick swipe ends, however quick it was (%i x %i)", (wide, tall) => {
    const { swipe, markAt } = marksOf([wide, tall]);
    const [high, low] = [tall * 0.36, tall * 0.82];
    for (const [long, step] of [[7, 0.35], [40, 8], [80, 1000 / 60], [150, 1000 / 60], [150, 50]] as const) for (const [from, to] of [[high, low], [low, high], [low, tall * 0.55]] as const) {
      expect(Math.abs(swipe(from, to, long, { step }).opens - markAt(to)), `${from} to ${to} in ${long} ms`).toBeLessThanOrEqual(0.6);
    }
  });
  test("so a second one always leads on, and never to the group that is open already", () => {
    const { swipe, markAt } = marksOf([390, 542]);
    for (let end = 150; end <= 370; end += 9) for (const long of [7, 60, 90, 140]) {
      const { opens: first } = swipe(130, 470, long);
      const { opens: second } = swipe(470, end, long);
      expect(second, `to ${end} in ${long} ms`).toBeLessThan(first);
      expect(Math.abs(second - markAt(end))).toBeLessThanOrEqual(0.6);
    }
  });
  test("but a slow one opens the name that it has read, though its mark is further on", () => {
    const { swipe, markAt } = marksOf([390, 542]);
    const { read, opens } = swipe(300, 400, 1200, { rests: 100 });
    expect(opens).toBe(read);
    expect(markAt(400) - opens, "The names go slower than the marks").toBeGreaterThan(3);
  });
  test("and one that stops before it leaves opens what stands beside it", () => {
    const { swipe } = marksOf([390, 542]);
    const { read, opens } = swipe(200, 440, 100, { rests: 400 });
    expect(opens).toBe(read);
  });
});
