import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { standFor } from "../app/word-planet/effects/signs/sky-sign.ts";
import { footOf, LIGHT } from "../app/word-planet/effects/signs/cast.ts";
import { SHEETS, sheetOf } from "../app/word-planet/effects/signs/sheets.ts";
import { COLUMNS, OPEN, WHEELS } from "../app/word-planet/groups.ts";
import type { Label, Sight } from "../app/word-planet/moments.ts";
import { InSky } from "../app/word-planet/moons/in-sky.ts";
import { Letters, type LettersFile } from "../app/word-planet/paint/letters.ts";
import type { Hit, Play } from "../app/word-planet/play.ts";
import { Round } from "../app/word-planet/round.ts";
import { Side } from "../app/word-planet/side.ts";
import { headOf, SIGN } from "../app/word-planet/sizes.ts";
import { Travel } from "../app/word-planet/travel.ts";
import { ROUND_OF_WORDS } from "../app/word-planet/words.ts";

const letters = new Letters(JSON.parse(readFileSync("app/word-planet/letters.json", "utf8")) as LettersFile);
/** How much of a window is free above the line, which grows with it as `line.css` says. */
const freeOf = (wide: number, high: number) => high - 46 - 2.75 * Math.min(34, Math.max(22, 22 + (wide - 1300) * 0.0087));

/** The planet with all words, each with enough games, and what it draws. */
function planetIn(wide: number, high: number, { ratio = 1, isPhone = false }: { ratio?: number; isPhone?: boolean } = {}) {
  const [covers, labels]: [Hit[], Label[]] = [[], []];
  const tall = isPhone ? high - 122 : freeOf(wide, high);
  const play = {
    book: { left: () => ROUND_OF_WORDS, count: (at: number) => 40 + ((at * 7919) % 3000), best: (at: number) => Array.from({ length: 15 }, (_, nth) => at * 15 + nth), isLess: false },
    glass: { measure: (text: string, size: number) => letters.measure(text, size), soon: () => {}, shape: () => {}, say: () => {}, ratio }, secrets: { ofWord: () => 0, of: () => 0 },
    wide, tall, deep: high, free: tall + 10, over: 0, isPhone, calm: false, pointer: null, say: () => {}, travel: new Travel(false), hints: { of: () => 0 },
    label: (label: Label) => labels.push(label), put: (game: number, x: number, y: number, w: number) => covers.push({ game, x, y, w }),
  } as unknown as Play;
  const round = isPhone ? new Side(play, 1) : new Round(play, 1);
  /** Each group in the middle, seen from that height. */
  const groups = (z: number) => round.blocks.map((block) => {
    const { name, from, to } = block.land;
    round.wheel.put(z === COLUMNS ? round.middleOf(block) : Math.round((from + to - 1) / 2));
    round.jumps(z);
    [covers.length, labels.length] = [0, 0];
    round.drawCovers(1000, 16);
    round.drawNames(16);
    const { look: { s, x, y, r } } = round;
    const sight = { wide, tall, scale: s, covers, moons: [], ground: { x, y, r }, glass: { ratio } } as unknown as Sight;
    return { name, words: round.words.slice(from, to).map(({ text }) => text), covers: [...covers], labels: [...labels], stand: standFor(sight, sheetOf(name)!, 0.16) };
  });
  /** The covers on the way from one height to another, picture by picture. */
  const way = (from: number, to: number, pictures: number) => Array.from({ length: pictures + 1 }, (_, k) => {
    round.jumps(from + ((to - from) * k) / pictures);
    covers.length = 0;
    round.drawCovers(1000, 16);
    return new Map(covers.map((cover) => [cover.game, cover]));
  });
  /** Each group in the middle below moons, which are there by so much: how the edge stands, the names in sight, the words that can be read, and which of those a name lies on. */
  const below = (crown: number, pair: { aside: number; y: number; r: number } | null = null) => round.blocks.map((block) => {
    [round.crown, round.flat, round.low] = [crown, crown, 0.8 * crown];
    round.jumps(COLUMNS);
    round.wheel.put(round.middleOf(block));
    round.settle(new InSky(play, round as Round).look(round.at(COLUMNS), 0));
    [covers.length, labels.length] = [0, 0];
    round.drawCovers(1000, 16);
    round.drawNames(16);
    const { s, x, y, r } = round.look;
    const moons = pair ? [-1, 1].map((side) => ({ x: wide / 2 + side * pair.aside * s, y: pair.y * s, r: pair.r * s })) : [];
    const sight = { wide, tall, scale: s, covers, moons, ground: { x, y, r }, glass: { ratio } } as unknown as Sight;
    const placed = labels.map((label) => ({ ...label, along: round.polar(label).turn * r, deep: round.polar(label).under }));
    const names = placed.filter((label) => label.what === "group" && label.x + label.half > 0 && label.x - label.half < wide);
    const words = placed.filter((label) => label.what === "word" && label.x - label.half > 0 && label.x + label.half < wide && label.seen > 0.45);
    // Letters reach so far below and above the middle of their line.
    const isOver = (name: Label & { deep: number; along: number }, word: Label & { deep: number; along: number }) =>
      Math.abs(word.along - name.along) < word.half + name.half && word.deep - 0.4 * word.size < name.deep + (/[gjpqy]/.test(name.text) ? 0.56 : 0.42) * name.size;
    return {
      name: block.land.name, edge: y - r, words: words.length, covers: [...covers], stand: standFor(sight, sheetOf(block.land.name)!, 0.16),
      sizes: new Map(placed.map((label) => [`${label.what} ${label.text}`, label.size])), places: new Map(placed.map((label) => [`${label.what} ${label.text}`, label.y])),
      over: names.flatMap((name) => words.filter((word) => isOver(name, word)).map((word) => `${name.text} lies on ${word.text}`)),
    };
  });
  return { round, groups, way, below };
}

test("no sign is taller than the room that is kept for it", () => {
  expect(Object.entries(SHEETS).filter(([, { h }]) => h - 2 * LIGHT > SIGN).map(([name]) => name), "Draw it lower, or keep more room with SIGN").toEqual([]);
});

/** From 1440 x 900 on, and the lower ones of usual computers, also on finer screens. */
const WINDOWS = [[1440, 900, 1], [1440, 900, 2], [1920, 950, 1], [1920, 1080, 1], [1920, 1080, 1.25], [1900, 1300, 1], [2560, 1080, 1], [2560, 1440, 1.5], [2450, 1950, 1], [3440, 1440, 1], [1280, 720, 1], [1366, 768, 1], [1536, 864, 1.25]] as const;

describe.each(WINDOWS)("in a window of %i x %i on a screen %d times as fine", (wide, high, ratio) => {
  const { round, groups } = planetIn(wide, high, { ratio });

  test.each([["group", COLUMNS], ["words", WHEELS]])("each group has its sign before the %s, between the page's head and the covers", (_, z) => {
    const faults = groups(z).flatMap(({ name, covers, stand }) => {
      if (!stand) return `${name} has no room`;
      const sheet = SHEETS[sheetOf(name)!]!;
      const foot = footOf(sheetOf(name)!, stand);
      const [top, low] = [foot - (sheet.y - LIGHT) * stand.cell, foot + (sheet.h - sheet.y - LIGHT) * stand.cell];
      const lies = covers.filter(({ x, y, w }) => Math.abs(x - stand.x) < w / 2 + 30 * stand.cell && y - w / 1.5 < low);
      return [stand.cell * ratio < 1 && `${name} is too small`, top < headOf(wide) - 0.01 && `${name} reaches into the head`, lies.length > 0 && `${name} stands on a cover`].filter((fault) => fault !== false);
    });
    expect(faults).toEqual([]);
  });

  test("covers are hardly smaller, and every word of a group can be read", () => {
    expect(Math.min(round.headroom.covers, round.headroom.towers)).toBeGreaterThanOrEqual(0.85);
    const faults = groups(COLUMNS).flatMap(({ name, words, labels }) => {
      const seen = new Map(labels.filter(({ what }) => what === "word").map((label) => [label.text, label.seen]));
      return words.filter((text) => (seen.get(text) ?? 0) < 0.6).map((text) => `${name}: ${text}`);
    });
    expect(faults).toEqual([]);
  });
});

test("where the window makes room the covers travel between the levels as they do in a large one", () => {
  const MIDDLE = 700;
  /** The largest change of a cover from one picture to the next, in parts of the window's scale. */
  const largest = (wide: number, high: number) => {
    const { round, way } = planetIn(wide, high);
    round.wheel.put(MIDDLE);
    round.jumps(COLUMNS);
    const pictures = way(0, OPEN, 900);
    const most = { w: 0, far: 0 };
    for (const [k, now] of pictures.slice(1).entries()) for (const [game, { x, y, w }] of now) {
      const before = pictures[k]!.get(game);
      // Those of the words around the middle. On the other side of the planet the round closes.
      if (!before || Math.abs(game / 15 - MIDDLE) > 90) continue;
      most.w = Math.max(most.w, Math.abs(w - before.w) / round.scale);
      most.far = Math.max(most.far, Math.hypot(x - before.x, y - before.y) / round.scale);
    }
    return most;
  };
  const [low, large] = [largest(1440, 900), largest(2450, 1950)];
  expect(low.w).toBeLessThan(large.w * 1.2);
  expect(low.far).toBeLessThan(large.far * 1.2);
});

/** How many words could be read below moons before windows made room for the signs, on average over all groups in the middle. And where two moons that are one stood on the page, in parts of the window's scale. */
const BEFORE = [
  [1280, 720, 46.4, { aside: 70, y: 265, r: 96 }], [1440, 900, 71.6, { aside: 94, y: 285, r: 130 }],
  [1920, 1080, 74.3, { aside: 88, y: 249, r: 121 }], [2450, 1950, 65, { aside: 110, y: 263, r: 152 }],
] as const;

describe.each(BEFORE)("below moons in a window of %i x %i", (wide, high, before, pair) => {
  const { round, below } = planetIn(wide, high);

  test("no name of a group lies on a word, and as many words can be read as without room for signs", () => {
    const seen = below(1);
    expect(seen.flatMap(({ over }) => over)).toEqual([]);
    expect(seen.reduce((sum, { words }) => sum + words, 0) / seen.length).toBeGreaterThanOrEqual(before);
  });

  test("each group has its sign beside two moons that are one", () => {
    expect(below(1, pair).filter(({ stand }) => !stand || Math.abs(stand.x - wide / 2) > wide * 0.4).map(({ name }) => name)).toEqual([]);
  });

  test("moons push the edge down alone, and covers don't come to those of the next group", () => {
    const [{ edge, covers }] = below(1) as [ReturnType<typeof below>[number]];
    expect(edge).toBeCloseTo((0.29 + 0.255) * round.play.tall - round.headroom.moons);
    const inRow = covers.filter(({ y }) => y < high / 2 + 200).toSorted((a, b) => a.x - b.x);
    expect(inRow.slice(1).filter(({ x, y, w }, k) => Math.hypot(x - inRow[k]!.x, y - inRow[k]!.y) < w * 0.98)).toEqual([]);
  });

  test("while they come everything goes one way, without a jump", () => {
    const steps = Array.from({ length: 101 }, (_, k) => below(k / 100)[20]!);
    const faults = steps.slice(1).flatMap((now, k) => {
      const last = steps[k]!;
      const jumps = [...now.sizes].filter(([name, size]) => Math.abs(size - (last.sizes.get(name) ?? size)) > 0.02 * size || Math.abs(now.places.get(name)! - (last.places.get(name) ?? now.places.get(name)!)) > 0.012 * high);
      return [now.edge <= last.edge && "the edge goes back", ...jumps.map(([name]) => `${name} jumps at ${k}`)].filter((fault) => fault !== false);
    });
    expect(faults).toEqual([]);
  });
});

test("a large window, a very low one and a phone make no room", () => {
  const roomIn = (wide: number, high: number, isPhone = false) => {
    const { round } = planetIn(wide, high, { isPhone });
    round.jumps(COLUMNS);
    const { column, ...room } = round.headroom;
    expect(column).toBeCloseTo(650 * round.high);
    return room;
  };
  const NONE = { covers: 1, towers: 1, groups: 0, wheels: 0, moons: 0 };
  expect([roomIn(2450, 1950), roomIn(1280, 600), roomIn(1280, 500), roomIn(390, 844, true)]).toEqual([NONE, NONE, NONE, NONE]);
});
