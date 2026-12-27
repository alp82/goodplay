import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { standFor } from "../app/word-planet/effects/signs/sky-sign.ts";
import { footOf, LIGHT } from "../app/word-planet/effects/signs/cast.ts";
import { SHEETS, sheetOf } from "../app/word-planet/effects/signs/sheets.ts";
import { COLUMNS, OPEN, WHEELS } from "../app/word-planet/groups.ts";
import type { Label, Sight } from "../app/word-planet/moments.ts";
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
  return { round, groups, way };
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

test("a large window, a very low one and a phone make no room", () => {
  const roomIn = (wide: number, high: number, isPhone = false) => {
    const { round } = planetIn(wide, high, { isPhone });
    round.jumps(COLUMNS);
    const { column, ...room } = round.headroom;
    expect(column).toBeCloseTo(650 * round.high);
    return room;
  };
  const NONE = { covers: 1, towers: 1, groups: 0, wheels: 0 };
  expect([roomIn(2450, 1950), roomIn(1280, 600), roomIn(1280, 500), roomIn(390, 844, true)]).toEqual([NONE, NONE, NONE, NONE]);
});
