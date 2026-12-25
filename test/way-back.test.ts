import { describe, expect, test } from "vitest";
import { besideOf } from "../app/back/around.ts";
import { type From, fromOf, isWhole } from "../app/back/from.ts";
import { firstPile, type Pile, replaced, type Stop } from "../app/back/lying.ts";
import { goTo, turnTo } from "../app/back/pile.ts";
import { breathOf, type Head, lightOf } from "../app/back/veil.ts";

const from = (at: string): From => ({ at, path: "/", name: "calm", list: "words", beside: [] });
const stop = (key: string, path = key, more: Partial<Stop> = {}): Stop => ({ key, path, from: null, isHome: false, isNew: true, ...more });
const walk = (first: Stop, ...stops: Stop[]): Pile => stops.reduce((pile, next) => goTo(pile, next, true), firstPile(first));
const lies = ({ now, below, leaves }: Pile) => [now, below, leaves].map((one) => one?.key ?? null);

const [HOME, ALL] = [stop("1", "/"), stop("2", "/games")];
const GAME = stop("3", "/game/a-1", { from: from("1") });

describe("the pages that lie there", () => {
  test("a game lies above the page that it was opened from, and leaves it lying there", () => {
    expect(lies(walk(HOME, GAME))).toEqual(["3", "1", null]);
  });

  test("going back shows the page below at once, and the game leaves", () => {
    const pile = turnTo(walk(HOME, GAME), "1")!;
    expect(lies(pile)).toEqual(["1", null, "3"]);
    // The router comes along later, and changes nothing.
    expect(lies(goTo(pile, HOME, true))).toEqual(["1", null, "3"]);
    // Whoever turns round on the way is in the game again.
    expect(lies(turnTo(pile, "3")!)).toEqual(["3", "1", null]);
  });

  test("the page keeps its number, so that nothing on it begins anew", () => {
    const pile = walk(HOME, GAME);
    expect(turnTo(pile, "1")!.now.id).toBe(pile.below!.id);
  });

  test("only one page is kept: the one before a similar game is that game's own", () => {
    const next = stop("4", "/game/b-2", { from: from("3") });
    expect(lies(walk(HOME, GAME, next))).toEqual(["4", "3", null]);
  });

  test("whoever goes on from a game to anywhere else has left the page below", () => {
    expect(lies(walk(HOME, GAME, ALL))).toEqual(["2", null, null]);
  });

  test("only a page that opens above another one comes in parts, because whoever goes back or forward may be further down on it", () => {
    expect(walk(HOME, GAME).now.comes).toBe(true);
    expect(walk(HOME, { ...GAME, isNew: false }).now.comes).toBe(false);
    expect(goTo(walk(HOME), GAME, false).now.comes).toBe(false);
  });

  test("until two pages can lie there, the next one takes the place of the one before", () => {
    const first = firstPile(HOME);
    const game = replaced(first, GAME);
    expect(lies(game)).toEqual(["3", null, null]);
    expect(game.now.from?.at, "Its arrow is right all the same").toBe("1");
    expect(replaced(game, { ...GAME, key: "3#", from: null }).now, "A jump on the page is no other page").toMatchObject({ id: game.now.id, from: { at: "1" } });
    expect(replaced(first, ALL).now.id, "All that is no game shares one page").toBe(first.now.id);
    expect(lies(goTo(game, HOME, true)), "From then on it goes home as always").toEqual(["1", null, "3"]);
  });

  test("a game from outside flies to its place on the planet, and back into its page", () => {
    const outside = stop("5", "/game/c-3");
    const home = walk(outside, { ...ALL, isHome: true });
    expect(lies(home)).toEqual(["2", null, "5"]);
    const landed = { ...home, leaves: null };
    expect(lies(goTo(landed, outside, true))).toEqual(["5", "2", null]);
  });

  test("after a reload the way home still leads home", () => {
    expect(lies(walk(GAME, HOME))).toEqual(["1", null, "3"]);
  });

  test("a jump on the page and another side stay on the page, and it knows where somebody came from", () => {
    const pile = walk(HOME, GAME, stop("default /game/a-1", "/game/a-1"));
    expect(lies(pile)).toEqual(["default /game/a-1", "1", null]);
    expect(pile.now.from).toEqual(from("1"));
  });

  test("a device with little memory keeps none", () => {
    expect(lies(goTo(firstPile(HOME), GAME, false))).toEqual(["3", null, null]);
  });

  test("words on the same planet share one page, and it forgets no more than its address", () => {
    const pile = walk(HOME, stop("2", "/feel/calm"));
    expect(lies(pile)).toEqual(["2", null, null]);
    expect(pile.now.id).toBe(0);
  });
});

describe("where somebody came from", () => {
  test("what an older version of the site wrote there is nobody's way back", () => {
    for (const state of [null, undefined, {}, { from: null }, { from: { at: "1" } }, { led: true }]) expect(fromOf(state)).toBeNull();
    expect(fromOf({ from: from("1") })).toEqual(from("1"));
  });

  test("a place without a name is the whole planet", () => {
    expect([isWhole(null), isWhole(from("1")), isWhole({ ...from("1"), name: "" })]).toEqual([false, false, true]);
  });

  test("the covers around one that leans hang around it as if it stood straight", () => {
    const turn = Math.PI / 6;
    const own = { x: 100, y: 200, w: 50, turn };
    const next = { x: 100 + Math.cos(turn) * 60, y: 200 + Math.sin(turn) * 60, w: 50, turn, image: "a" };
    expect(besideOf(own, [next])).toEqual([{ image: "a", x: 1.2, y: 0, w: 1, turn: 0 }]);
  });

  test("what is far away, lies on the same spot or has no picture is no neighbour", () => {
    const own = { x: 0, y: 0, w: 10 };
    expect(besideOf(own, [{ x: 100, y: 0, w: 10, image: "far" }, { x: 0, y: 30, w: 10, image: "below" }, { x: 1, y: 1, w: 10, image: "same" }, { x: 11, y: 0, w: 10, image: undefined }])).toEqual([]);
  });
});

describe("how much of the row is seen", () => {
  const HEAD: Head = { wide: 1440, cover: { left: 32, width: 396, height: 528 }, words: { left: 494, reach: 1214, name: 110 }, isPhone: false };
  /** How much one of the gradients lets through there. */
  const seen = (gradient: string, at: number): number => {
    const stops = [...gradient.matchAll(/rgb\(0 0 0 \/ ([\d.]+)\) (-?[\d.]+)px/g)].map(([, much, where]) => [Number(where), Number(much)] as const);
    const next = stops.findIndex(([where]) => where >= at);
    const [[x0, a], [x1, b]] = [stops[Math.max(0, next - 1)]!, stops[next < 0 ? stops.length - 1 : next]!];
    return x1 === x0 ? b : a + ((b - a) * (at - x0)) / (x1 - x0);
  };
  const parts = (mask: string) => mask.split("linear-gradient(").slice(1);

  test("at rest it is gone before the words begin", () => {
    const [across] = parts(breathOf(HEAD));
    expect(seen(across!, 440)).toBeGreaterThan(0.1);
    expect(seen(across!, 540)).toBe(0);
  });

  test("on the cover itself nothing of it is seen", () => {
    for (const mask of [breathOf(HEAD), lightOf(HEAD)]) expect(seen(parts(mask)[0]!, 200)).toBe(0);
  });

  test("under a hand it is dark where words stand, and bright beyond them", () => {
    const [, , , across, along] = parts(lightOf(HEAD));
    expect(seen(across!, 700)).toBe(1);
    expect(seen(across!, 1400)).toBeLessThan(0.05);
    expect(seen(along!, 110)).toBeGreaterThan(0.6);
    expect(seen(along!, 300)).toBeCloseTo(0.9);
  });
});
