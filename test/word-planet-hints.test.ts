import { setMaxListeners } from "node:events";
import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { COLUMNS, OPEN, WALL, WHEELS } from "../app/word-planet/groups.ts";
import { hearAll, Hints, type Kind } from "../app/word-planet/hints.ts";
import { Landing } from "../app/word-planet/landing.ts";
import { Moments } from "../app/word-planet/moments.ts";
import { Letters, type LettersFile } from "../app/word-planet/paint/letters.ts";
import type { Drawn as Lies } from "../app/word-planet/travel.ts";
import type { KeptMoon } from "../app/word-planet/moons/moon.ts";
import type { Play } from "../app/word-planet/play.ts";
import { Scene } from "../app/word-planet/scene.ts";
import { Travel } from "../app/word-planet/travel.ts";
import { ROUND_OF_WORDS, wordAt } from "../app/word-planet/words.ts";

const kept = new Map<string, string>();
const page = new EventTarget();
setMaxListeners(100, page);
const PICTURE = 16;
/** A slow computer sees the same, and draws less. */
const SLOW = 40;
let clock = 0;
vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, text: string) => kept.set(key, text) });
vi.stubGlobal("document", { activeElement: null, querySelector: () => null });
vi.stubGlobal("HTMLInputElement", EventTarget);
vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
vi.stubGlobal("matchMedia", () => ({ matches: false }));
vi.spyOn(performance, "now").mockImplementation(() => clock);
beforeEach(() => {
  kept.clear();
  clock = 1000;
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Nothing happens for so many seconds. Gives what was shown by then, with the second in which it began and how much of it was there at most. */
function rests(hints: Hints, seconds: number, { kinds = ["throw", "nearer"] as Kind[], place = "here" } = {}) {
  const shown: { kind: Kind; at: number; most: number }[] = [];
  for (let t = 0; t < seconds * 1000; t += PICTURE) {
    const before = hints.speaks;
    hints.tick(PICTURE, true, { place: () => place, kinds: () => kinds });
    if (hints.speaks && !before) shown.push({ kind: hints.speaks, at: Math.round(t / 1000), most: 0 });
    const own = shown.at(-1);
    if (own && hints.speaks) own.most = Math.max(own.most, hints.part);
  }
  return shown;
}

describe("when a hint comes", () => {
  test("only after a real while in which nothing happened, and then none follows by itself", () => {
    expect(rests(new Hints(false), 120)).toEqual([{ kind: "throw", at: 7, most: 1 }]);
  });
  test("whatever happens begins the wait anew, and at the same place the next one waits twice as long", () => {
    const hints = new Hints(false);
    for (let k = 0; k < 10; k += 1) {
      expect(rests(hints, 6)).toEqual([]);
      hints.touch();
    }
    expect(rests(hints, 20).map(({ kind, at }) => [kind, at])).toEqual([["throw", 7]]);
    hints.touch();
    expect(rests(hints, 40).map(({ kind, at }) => [kind, at])).toEqual([["nearer", 14]]);
    hints.touch();
    expect(rests(hints, 40, { place: "there" }).map(({ kind, at }) => [kind, at])).toEqual([["throw", 7]]);
  });
  test("one that is there goes softly and at once, and what was hardly seen doesn't count", () => {
    const hints = new Hints(false);
    rests(hints, 7.7);
    expect(hints.speaks).toBe("throw");
    let last = hints.part;
    expect(last).toBeGreaterThan(0.2);
    hints.touch();
    let long = 0;
    for (; hints.part > 0; long += PICTURE) {
      hints.tick(PICTURE, true, { place: () => "here", kinds: () => ["throw"] });
      expect(hints.part).toBeLessThanOrEqual(last + 0.001);
      expect(last - hints.part, "It never blinks").toBeLessThan(0.15);
      last = hints.part;
    }
    expect(long).toBeLessThanOrEqual(400);
    expect(kept.has("goodplay.hands")).toBe(false);
    expect(rests(hints, 8).map(({ at }) => at), "It waits as if it had not been there").toEqual([7]);
  });
  test("each comes twice at most, and never once somebody has done it", () => {
    const hints = new Hints(false);
    hints.did("nearer");
    const shown = Array.from({ length: 12 }, (_, place) => {
      hints.touch();
      return rests(hints, 12, { place: `${place}` }).map(({ kind }) => kind);
    }).flat();
    expect(shown).toEqual(["throw", "throw"]);
  });
  test("it goes on with what a browser keeps from before, also what has no hint any more", () => {
    kept.set("goodplay.hands", JSON.stringify({ did: ["further", "keep", "throw"], shown: { words: 3 } }));
    const hints = new Hints(false);
    expect(hints.knows("throw")).toBe(true);
    expect(rests(hints, 20, { kinds: ["throw", "words"] })).toEqual([]);
    hints.did("words");
    expect(JSON.parse(kept.get("goodplay.hands")!)).toEqual({ did: ["further", "keep", "throw", "words"], shown: { words: 3 } });
  });
  test("a mouse that lies still says nothing, and nothing that happens is kept from anybody", () => {
    const hints = new Hints(false);
    const touch = vi.spyOn(hints, "touch");
    const stop = hearAll(hints);
    const moves = (clientX: number) => page.dispatchEvent(Object.assign(new Event("pointermove", { cancelable: true }), { clientX, clientY: 5 }));
    expect([moves(3), moves(3), moves(3), moves(4)]).toEqual([true, true, true, true]);
    expect(touch).toHaveBeenCalledTimes(2);
    for (const what of ["pointerdown", "keydown", "wheel", "scroll"]) page.dispatchEvent(new Event(what));
    expect(touch).toHaveBeenCalledTimes(6);
    stop();
    page.dispatchEvent(new Event("keydown"));
    expect(touch).toHaveBeenCalledTimes(6);
  });
});

const letters = new Letters(JSON.parse(readFileSync("app/word-planet/letters.json", "utf8")) as LettersFile);
/** All of the planet as it really is, but without a page and without a painter: that one only writes down where each cover and each name is, and where each arrow lies. */
function planetOf(kind: "computer" | "phone", { at, z, moons = [] }: { at: string; z: number; moons?: KeptMoon[] }) {
  const isPhone = kind === "phone";
  const [wide, tall] = isPhone ? [390, 722] : [1600, 890];
  const lie: string[] = [];
  const arrows: { x: number; y: number; alpha: number; glow: number }[] = [];
  const nothing = () => {};
  const rest = new Proxy({}, { get: () => nothing });
  const glass = Object.assign(Object.create(rest) as object, {
    covers: { ahead: [], has: () => true, isBusy: false, want: nothing, describe: nothing }, comes: { down: 0, seen: 1 }, wide, tall: tall + 110, frame: 100, rim: {},
    measure: (text: string, size: number) => letters.measure(text, size), canvas: { style: {} },
  });
  const landing = new Landing(nothing, isPhone);
  const travel = new Travel(false);
  const lies = (what: string, { x, y }: { x: number; y: number }, size: number, turn = 0) => void lie.push([what, ...[x, y, size].map((one) => one.toFixed(2)), turn.toFixed(4)].join(" "));
  const hints = new Hints(isPhone);
  const games = Array.from({ length: 90 }, (_, k) => k);
  const play = {
    book: { left: () => ROUND_OF_WORDS, count: () => 90, best: (word: number) => games.slice(0, 18).map((k) => word * 100 + k), wall: (word: number) => games.map((k) => word * 100 + k), told: () => null, name: () => "", takes: nothing, turnedTo: nothing, isWaiting: false, isLess: false, namesOf: () => null },
    glass, landing, travel, hints, moments: new Moments(), wide, tall, deep: tall + 110, free: tall + 10, over: 0, isPhone, calm: false, hasSecret: false, pointer: null, near: null,
    arrow: { begin: () => void (arrows.length = 0), put: (one: (typeof arrows)[number]) => one.alpha > 0.01 && arrows.push(one) },
    secrets: { ofWord: () => 0, of: () => 0, isShut: () => false, shutter: () => () => false, isAllSeen: true }, veil: { isAllSeen: true, isTold: false, near: () => null, keyed: nothing },
    blink: nothing, put: (game: number, x: number, y: number, w: number, look?: { turn?: number }) => lies(`${game}`, { x, y }, w, look?.turn), label: nothing,
    say: (_: unknown, text: string, spot: Lies, look: { turn?: number }) => lies(text, spot, spot.size, look.turn), hit: () => null, raised: () => null,
  } as unknown as Play;
  const element = () => Object.assign(new EventTarget(), { hidden: true, style: {}, setPointerCapture: nothing, matches: () => false, contains: () => false, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) });
  const [word, button, arrow] = [wordAt(at)!, element(), [element(), element()]];
  const heard = Object.fromEntries(["onOpen", "onOffer", "onSteer", "onGame", "onTell", "onCursor", "onLevel"].map((name) => [name, nothing])) as unknown as ConstructorParameters<typeof Scene>[2];
  const scene = new Scene(play, element() as unknown as HTMLElement, heard, { place: { word: word.address, z, rolled: 0, sky: { moons, open: [], rolled: 0 } }, at: [], group: null, button, arrows: arrow } as unknown as ConstructorParameters<typeof Scene>[3]);
  /** So many milliseconds, picture by picture. Gives where everything lay in each. */
  const goes = (long: number): string[] => Array.from({ length: Math.ceil(long / SLOW) }, () => {
    clock += SLOW;
    lie.length = 0;
    scene.draw(clock, SLOW);
    return lie.join("\n");
  });
  /** Until even the softest movement is over. Gives where everything lies then. */
  const settles = (): string => {
    goes(8000);
    hints.touch();
    return goes(SLOW)[0]!;
  };
  return { goes, settles, hints, scene, arrows, wide, tall };
}

describe.each(["computer", "phone"] as const)("on a %s", (kind) => {
  const STEPS: [name: string, z: number, kinds: Kind[]][] = [
    ["the whole planet", 0, kind === "phone" ? ["nearer", "words", "marks", "throw"] : ["nearer", "words", "throw"]],
    ["the columns", COLUMNS, kind === "phone" ? ["words", "marks"] : ["words", "throw"]],
    ["the words of a group", WHEELS, kind === "phone" ? ["words", "marks"] : ["words", "lands", "areas", "throw"]],
    ["an open word", OPEN, kind === "phone" ? ["words"] : ["words", "lands", "areas", "throw"]],
    ["a wall", WALL, ["wall", "throw"]],
  ];
  test.each(STEPS)("%s: every hint comes and goes, and nothing moves before, during and after it", (_, z, kinds) => {
    const { goes, settles, hints, scene, arrows, wide, tall } = planetOf(kind, { at: "make.farming", z });
    const there = settles();
    const { place } = scene;
    const seen: Kind[] = [];
    for (let k = 0; k < kinds.length; k += 1) {
      hints.touch();
      let most = 0;
      const lay = new Set<string>();
      for (let t = 0; t < 7000 * 2 ** k + 5000; t += 200) {
        expect(goes(200).filter((now) => now !== there), `${hints.speaks} after ${t} ms`).toEqual([]);
        if (hints.speaks && hints.speaks !== seen.at(-1)) seen.push(hints.speaks);
        most = Math.max(most, hints.part);
        if (hints.part < 0.1) continue;
        lay.add(arrows.map(({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`).join());
        expect(arrows.filter(({ x, y }) => x < 8 || x > wide - 8 || y < 8 || y > tall)).toEqual([]);
      }
      expect([most, hints.part, hints.speaks]).toEqual([1, 0, null]);
      expect(lay.size, "The arrows stay where they are").toBe(1);
      expect([...lay][0] !== "", `${seen.at(-1)} has arrows`).toBe(!["nearer", "throw"].includes(seen.at(-1)!) || (z === WALL && kind === "computer"));
    }
    expect(seen).toEqual(kinds);
    expect(scene.place).toEqual(place);
  });

  test.each([["join", []], ["part", ["feel.calm"]]] as [Kind, string[]][])("two moons: how to %s them comes first, and moves neither", (way, others) => {
    const { goes, settles, hints, arrows, scene } = planetOf(kind, { at: "make.farming", z: COLUMNS, moons: [{ word: "feel.calm", x: 0.3, stays: false, with: [] }, { word: "make.farming", x: 0.7, stays: false, with: others }] });
    settles();
    const { sky } = scene.place;
    goes(9000);
    expect([hints.speaks, hints.part > 0.9]).toEqual([way, true]);
    expect(arrows.filter(({ alpha }) => alpha > 0.5)).toHaveLength(way === "join" ? 2 : 1);
    expect(scene.place.sky).toEqual(sky);
  });
  test("the whole planet stands still by itself, however long nobody does anything", () => {
    const { goes, settles, scene, hints } = planetOf(kind, { at: "make.farming", z: 0 });
    for (const one of ["nearer", "words", "marks", "throw"] as const) hints.did(one);
    const there = settles();
    expect(new Set(goes(60_000))).toEqual(new Set([there]));
    scene.startOver();
    const again = settles();
    expect(new Set(goes(20_000)), "Neither after somebody has begun again").toEqual(new Set([again]));
  });
});
