import { afterEach, describe, expect, test, vi } from "vitest";
import { COLUMNS, OPEN, WALL, WHEELS } from "../app/word-planet/groups.ts";
import { Hints, type Way } from "../app/word-planet/hints.ts";
import { Lot } from "../app/word-planet/lot.ts";
import { Moments } from "../app/word-planet/moments.ts";
import type { Play } from "../app/word-planet/play.ts";
import { Round } from "../app/word-planet/round.ts";
import { Side } from "../app/word-planet/side.ts";
import { Spin } from "../app/word-planet/spin.ts";
import { type Drawn, Travel } from "../app/word-planet/travel.ts";
import { Grip } from "../app/word-planet/hands.ts";
import { LANDS, ROUND_OF_WORDS, type Word, wordAt } from "../app/word-planet/words.ts";

type Kind = "computer" | "phone";
const KINDS: Kind[] = ["computer", "phone"];
const landOf = (at: number) => LANDS.find(({ to }) => at < to)!.name;

/** The round of words, of which only some have games. */
function roundOf(kind: Kind, { at = "feel.tension", z = WHEELS as number }: { at?: string; z?: number } = {}) {
  let left: Word[] = ROUND_OF_WORDS;
  const isPhone = kind === "phone";
  const [wide, tall] = isPhone ? [412, 700] : [1440, 780];
  const play = {
    book: { count: (word: number) => (left.some((one) => one.at === word) ? 100 : 0), best: () => [], left: () => left, get isLess() { return left !== ROUND_OF_WORDS; } },
    glass: { measure: (text: string, size: number) => text.length * size * 0.55, soon: () => {} },
    moments: new Moments(), wide, tall, deep: tall + 100, free: tall + 10, over: 0, isPhone, calm: false, pointer: null, label: () => {}, put: () => {}, say: () => {}, travel: new Travel(false),
  } as unknown as Play;
  const start = wordAt(at)!.at;
  const round = isPhone ? new Side(play, start) : new Round(play, start);
  round.jumps(z);
  return {
    round, start, play,
    keeps(fits: (word: Word) => boolean) {
      left = ROUND_OF_WORDS.filter(fits);
      const goes = round.changes();
      round.settle(round.at(z));
      return goes;
    },
    all() {
      left = ROUND_OF_WORDS;
      round.changes();
      round.settle(round.at(z));
    },
  };
}
const middleOf = (round: Round) => round.words[round.center]!;

describe.each(KINDS)("the round of words on a %s, when a filter takes games away", (kind) => {
  const LEVELS = [0, COLUMNS, WHEELS, OPEN, WALL];
  const FEW: [name: string, fits: (word: Word) => boolean][] = [
    ["every third word", ({ at }) => at % 3 === 0],
    ["two groups", ({ at }) => ["Feelings", "Sports"].includes(landOf(at))],
    ["one group", ({ at }) => landOf(at) === "Sports"],
    ["thirteen words", ({ at }) => at % 119 === 7],
    ["one word", ({ at }) => at === 700],
  ];
  test.each(FEW)("%s stand together without a gap, on every level", (_, fits) => {
    for (const z of LEVELS) {
      const { round, keeps } = roundOf(kind, { z });
      keeps(fits);
      const words = ROUND_OF_WORDS.filter(fits);
      expect(round.words).toEqual(words);
      expect(round.n).toBe(words.length);
      // The groups follow each other from the first word to the last one, and each holds its own words.
      expect(round.blocks.map(({ land }) => land.name)).toEqual([...new Set(words.map(({ at }) => landOf(at)))]);
      expect(round.blocks.map(({ land }) => land.from)).toEqual([0, ...round.blocks.slice(0, -1).map(({ land }) => land.to)]);
      for (const [k, word] of words.entries()) expect(round.blocks[round.landAt[k]!]!.land.name).toBe(landOf(word.at));
      expect([round.areas[0]!.from, round.areas.at(-1)!.to]).toEqual([0, words.length]);
      // Every place of the wheel has a word, and everything that is measured is a number.
      for (const k of words.keys()) expect(Number.isFinite(round.turnOf(k)), `${z}: ${k}`).toBe(true);
      const { x, y, r, long } = round.look;
      expect([x, y, r, long].every(Number.isFinite)).toBe(true);
      for (const ring of round.wheel.rings) expect(ring.back(ring.of(0.3))).toBeCloseTo(0.3, 5);
    }
  });

  test("the word that one looks at stays before one, and what is taken away comes back", () => {
    for (const z of LEVELS) {
      const { round, start, keeps, all } = roundOf(kind, { z });
      keeps(({ at }) => at % 2 === start % 2);
      expect([middleOf(round).at, round.has(start)]).toEqual([start, true]);
      all();
      expect([middleOf(round).at, round.n]).toEqual([start, ROUND_OF_WORDS.length]);
    }
  });
  test("where it has no game any more, the closest one that has comes before one, also around the end of the round", () => {
    const { round, start, keeps } = roundOf(kind);
    keeps(({ at }) => at < start - 40 || at > start + 3);
    expect([middleOf(round).at, round.has(start)]).toEqual([start + 4, false]);
    const other = roundOf(kind, { at: ROUND_OF_WORDS[0]!.address });
    other.keeps(({ at }) => at > 200 && at < ROUND_OF_WORDS.length - 5);
    expect(middleOf(other.round).at).toBe(ROUND_OF_WORDS.length - 6);
  });

  test("a wheel that runs somewhere comes there", () => {
    const { round, start, keeps } = roundOf(kind);
    const now = performance.now();
    round.wheel.fly(start + 9, now);
    round.wheel.tick(now + 50);
    keeps(({ at }) => at !== start + 4 && at !== start + 5);
    expect(round.words[round.wrap(round.wheel.rest)]!.at).toBe(start + 9);
    for (let t = 0; t < 4000; t += 16) round.wheel.tick(now + 60 + t);
    expect(middleOf(round).at).toBe(start + 9);
  });
  test("a hand that holds a wheel goes on turning it from there", () => {
    const { round, keeps } = roundOf(kind);
    const far = (turn: number) => (turn * round.look.r) / round.pitch;
    const grip = new Grip(round.wheel, { ring: 0, turn: 0, now: 0, far });
    grip.drag(-0.02, 16);
    const before = round.wheel.at - Math.round(round.wheel.at);
    const { at: held } = middleOf(round);
    keeps(({ at: own }) => own % 2 === held % 2);
    expect(round.wheel.held).toBe(0);
    grip.follow(-0.02, 32);
    expect(round.wheel.at - Math.round(round.wheel.at)).toBeCloseTo(before, 6);
    const unit = round.unit(round.wheel.at);
    grip.drag(-0.03, 48);
    expect(round.unit(round.wheel.at) - unit).toBeCloseTo(far(0.01), 6);
  });

  test("a hint that turns the wheel just then ends, and puts it nowhere else afterwards", () => {
    const { round, start, keeps } = roundOf(kind);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    const [hints, from] = [new Hints(false, false), round.wheel.at];
    const way: Way = { kind: "words", color: [1, 1, 1], long: 300, paths: [], move: (x) => round.wheel.put(from + x) };
    let now = 0;
    const goes = (pictures: number) => { for (let k = 0; k < pictures; k += 1) hints.tick((now += 16), 16, true, () => [way]); };
    for (let k = 0; k < 4000 && Math.abs(round.wheel.at - from) < 0.2; k += 1) goes(1);
    expect(hints.speaks).toBe("words");
    hints.ends();
    keeps(({ at }) => at % 2 === start % 2);
    goes(60);
    expect([hints.speaks, middleOf(round).at]).toEqual([null, start]);
    vi.unstubAllGlobals();
  });
  test("the die brings only words that are there", () => {
    const { round, keeps } = roundOf(kind);
    keeps(({ at }) => landOf(at) === "Sports" && at % 2 === 0);
    const lot = new Lot(round);
    for (let k = 0; k < 40; k += 1) expect(round.words[lot.draw()]!.area).toBe(LANDS.find(({ name }) => name === "Sports")!.area);
  });
  test("where only one word is left, the die brings that", () => {
    const { round, keeps } = roundOf(kind);
    keeps(({ at }) => at === 700);
    expect(new Lot(round).draw()).toBe(0);
  });
  test("a word that the die is bringing still comes, or the closest one that is left", () => {
    const { round, play, keeps } = roundOf(kind);
    const spin = new Spin(play, round);
    const now = performance.now();
    const word = round.words[spin.throw(now)[0]!]!;
    spin.tick(now + 16, 16);
    spin.changes(now + 20, () => keeps(({ at }) => at === word.at || at % 5 === 0));
    expect([round.words[round.wrap(round.wheel.rest)]!.at, round.thrown]).toEqual([word.at, null]);
  });
});

describe("the way of everything to its new place", () => {
  const LOOK = { x: 0, y: 1000, r: 1000 };
  const nowhere = { of: new Map<number, number>(), end: 1 };
  /** Draws a picture of these things. Gives where each was seen, and how much of it. */
  function picture(travel: Travel, now: number, things: Record<string, Partial<Drawn>>, turns = nowhere) {
    const seen: Record<string, Drawn & { alpha: number }> = {};
    travel.tick(now, () => LOOK);
    for (const [key, at] of Object.entries(things)) travel.draw({ key, ...(key.startsWith("cw") && { word: Number(key.slice(2)) }) }, { x: 0, y: 0, size: 10, turn: 0, ...at }, (place, alpha) => (seen[key] = { ...place, alpha }));
    travel.leaves("c");
    travel.ends(() => turns);
    return seen;
  }
  afterEach(() => void vi.restoreAllMocks());

  test("begins where a thing was, goes along the edge, and ends where it belongs", () => {
    const travel = new Travel(false);
    let changes = 0;
    travel.begin(() => (changes += 1));
    picture(travel, 0, { ca: { x: 0, y: 0 } });
    expect(changes).toBe(1);
    const there = { ca: { x: 1000, y: 1000, turn: Math.PI / 2 } };
    expect(picture(travel, 1, there).ca!.x).toBeLessThan(1);
    const half = picture(travel, 200, there).ca!;
    expect(half.x > 100 && half.x < 950).toBe(true);
    expect(Math.hypot(half.x - LOOK.x, half.y - LOOK.y), "It never cuts through the planet").toBeCloseTo(1000, 6);
    expect(picture(travel, 1000, there).ca).toEqual({ x: 1000, y: 1000, size: 10, turn: Math.PI / 2, alpha: 1 });
    expect(travel.isOn).toBe(false);
  });
  test("what has no place any more goes, and what is new comes", () => {
    const travel = new Travel(false);
    travel.begin(() => {});
    const painted = picture(travel, 0, { ca: {}, cb: { x: 50 } });
    expect(Object.keys(painted)).toEqual(["ca", "cb"]);
    const seen: Record<string, number>[] = [];
    for (const now of [100, 200, 600]) {
      delete painted.ca;
      const here = picture(travel, now, { cb: { x: 50 }, cc: { x: 90 } });
      seen.push({ ca: (painted as typeof here).ca?.alpha ?? 0, cb: here.cb!.alpha, cc: here.cc!.alpha });
    }
    expect(seen.map(({ cb }) => cb)).toEqual([1, 1, 1]);
    expect(seen[0]!.ca! > seen[1]!.ca! && seen[1]!.ca! > 0 && seen[2]!.ca === 0).toBe(true);
    expect(seen[0]!.cc! < seen[1]!.cc! && seen[2]!.cc === 1).toBe(true);
  });
  test("what stood outside of the window comes in from that side", () => {
    const travel = new Travel(false);
    let of = new Map([[7, 3]]);
    const turns = () => ({ of, end: 0.8 });
    travel.begin(() => (of = new Map([[7, 0.1]])));
    travel.tick(0, () => LOOK);
    travel.ends(turns);
    const place = { x: Math.sin(0.1) * 1000, y: 1000 - Math.cos(0.1) * 1000 };
    const first = picture(travel, 1, { cw7: place }).cw7!;
    expect([first.x, first.alpha]).toEqual([expect.closeTo(Math.sin(0.8) * 1000, 0), 1]);
    expect(picture(travel, 1000, { cw7: place }).cw7!.x).toBeCloseTo(place.x, 6);
  });
  test("in the columns a name goes no way across the others, and still does on the wheels", () => {
    for (const hasColumns of [true, false]) {
      const travel = new Travel(false);
      let of = new Map([[7, 0], [8, 3], [9, 0.1]]);
      const painted: Record<string, { x: number; alpha: number }[]> = {};
      const draws = (now: number, names: Record<number, number>) => {
        travel.tick(now, () => LOOK);
        for (const name of [7, 8, 9]) painted[name] = [];
        for (const [name, turn] of Object.entries(names)) travel.draw({ key: `n${name}`, word: Number(name) }, { x: Math.sin(turn) * 1000, y: 1000 - Math.cos(turn) * 1000, size: 20, turn }, ({ x }, alpha) => void painted[name]!.push({ x, alpha }));
        travel.leaves("n");
        travel.ends(() => ({ of, end: 0.8, hasColumns }));
      };
      travel.begin(() => (of = new Map([[7, 0.3], [8, 0.2], [9, 3]])));
      draws(0, { 7: 0, 9: 0.1 });
      draws(60, { 7: 0.3, 8: 0.2 });
      const all = [7, 8, 9].flatMap((name) => painted[name]!.map(({ x }) => Math.round(x)));
      const still = [0.3, 0, 0.2, 0.1].map((turn) => Math.round(Math.sin(turn) * 1000));
      expect(still.filter((place) => all.includes(place))).toEqual(hasColumns ? still : []);
      expect(all).toHaveLength(hasColumns ? 4 : 3);
    }
  });
  test("a second change begins where everything is drawn just then, and only the last of several counts", () => {
    const travel = new Travel(false);
    travel.begin(() => {});
    picture(travel, 0, { ca: {} });
    const [one, two] = [{ ca: { x: 1000, y: 1000 } }, { ca: { x: -1000, y: 1000 } }];
    const done: string[] = [];
    travel.begin(() => done.push("never"));
    travel.begin(() => done.push("last"));
    const before = picture(travel, 200, one).ca!;
    expect(done).toEqual(["last"]);
    expect(picture(travel, 200, two).ca!.x).toBeCloseTo(before.x, 6);
  });
  test("whoever wants less movement has it there at once", () => {
    const travel = new Travel(true);
    travel.begin(() => {});
    picture(travel, 0, { ca: {} });
    expect(picture(travel, 1, { ca: { x: 1000, y: 1000 } }).ca).toEqual({ x: 1000, y: 1000, size: 10, turn: 0, alpha: 1 });
  });
});
