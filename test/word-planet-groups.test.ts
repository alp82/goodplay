import { describe, expect, test } from "vitest";
import { COLUMNS, groupPath, slugOf, WHEELS } from "../app/word-planet/groups.ts";
import { landMoved, OLD_GROUPS } from "../app/word-planet/moved.server.ts";
import type { Play } from "../app/word-planet/play.ts";
import { Round } from "../app/word-planet/round.ts";
import { Side } from "../app/word-planet/side.ts";
import { Travel } from "../app/word-planet/travel.ts";
import { landCalled, LANDS, ROUND_OF_WORDS, type Word } from "../app/word-planet/words.ts";

/** Fewer words make a group look empty, and more can't be taken in. */
const [LEAST, MOST] = [8, 48];

describe("the groups", () => {
  test("none is nearly empty, and none too long to be taken in", () => {
    expect(LANDS.filter(({ from, to }) => to - from < LEAST || to - from > MOST).map(({ name, from, to }) => `${name} ${to - from}`)).toEqual([]);
  });

  test("no two names have a word in common that says something", () => {
    const SMALL = new Set(["a", "and", "from", "good", "how", "is", "it", "of", "on", "in", "your", "you"]);
    const said = LANDS.flatMap(({ name }) => slugOf(name).split("-").filter((word) => !SMALL.has(word)).map((word) => [word.replace(/s$/, ""), name] as const));
    // Two kinds: of worlds, and of stories.
    expect(said.filter(([word], at) => word !== "kind" && said.findIndex(([other]) => other === word) !== at)).toEqual([]);
  });

  test("an old address leads to a group that is there, and none that is there leads away", () => {
    for (const slug of OLD_GROUPS) expect([slug, landMoved(slug)?.name]).toEqual([slug, expect.any(String)]);
    expect(OLD_GROUPS.filter((slug) => landCalled(slug))).toEqual([]);
    expect([landMoved("constructor"), landMoved("feelings"), landMoved("no-such-group")]).toEqual([undefined, undefined, undefined]);
    expect(groupPath(landMoved("party-and-horror")!.name)).toBe("/feel/words/horror");
  });
});

const letters = (text: string, size: number) => text.length * size * 0.55;
/** A planet on which only these words have games, by the place of each among them. */
function roundOf(words: Word[], best: number[][], isPhone = false) {
  const put: { game: number; x: number; y: number; w: number; alpha: number }[] = [];
  const [wide, tall] = isPhone ? [390, 722] : [1650, 900];
  const play = {
    book: { left: () => words, count: () => 100, best: (at: number) => best[words.findIndex((word) => word.at === at)] ?? [], isLess: true },
    glass: { measure: letters, soon: () => {}, shape: () => {}, say: () => {} }, secrets: { ofWord: () => 0, of: () => 0 },
    wide, tall, deep: tall + 100, free: tall + 10, over: 0, isPhone, calm: false, pointer: null, label: () => {}, say: () => {}, travel: new Travel(false), hints: { of: () => 0 },
    put: (game: number, x: number, y: number, w: number, { alpha = 1 }: { alpha?: number } = {}) => put.push({ game, x, y, w, alpha }),
  } as unknown as Play;
  const round = isPhone ? new Side(play, 1) : new Round(play, 1);
  round.jumps(COLUMNS);
  /** The covers from one height, those of a game that is there twice only once, as large as the larger one. */
  const seenAt = (z: number) => {
    round.settle(round.at(z));
    if (round instanceof Side) { round.keep(); round.tick(); round.follows(16); }
    put.length = 0;
    round.drawCovers(1000, 16);
    return new Map(put.filter(({ alpha }) => alpha > 0.02).toSorted((a, b) => a.w * a.alpha - b.w * b.alpha).map((one) => [one.game, one]));
  };
  return { round, seenAt };
}
const { from } = landCalled("choices-and-endings")!;
const THREE = ROUND_OF_WORDS.slice(from, from + 3);
/** Fifteen games for each word. All three have the same best one, and the first two the same second one. */
const BEST = [0, 1, 2].map((word) => [1000, word < 2 ? 1001 : 300, ...Array.from({ length: 13 }, (_, k) => word * 100 + k)]);

describe("the covers above a group", () => {
  test("three words with enough games fill the row, each game once, and each word gives as many", () => {
    const { round } = roundOf(THREE, BEST);
    const many = Math.floor((round.blocks[0]!.long - 16) / 88);
    const { lots } = round.blocks[0]!;
    expect(lots.filter(({ row }) => row === 0)).toHaveLength(many);
    expect(lots.length).toBeGreaterThan(many);
    const games = lots.map(({ k, nth }) => round.games(k)[nth]!);
    expect(new Set(games).size).toBe(games.length);
    const each = [0, 1, 2].map((k) => lots.filter((lot) => lot.k === k).length);
    expect(Math.max(...each) - Math.min(...each)).toBeLessThanOrEqual(2);
  });

  test("the best game of each word comes before any second one, and where there are no more games the places stay free", () => {
    const all = roundOf(THREE, [[1, 2, 3], [4, 5, 6], [7, 8, 9]]).round.blocks[0]!.lots;
    expect(all.slice(0, 3).map(({ nth }) => nth)).toEqual([0, 0, 0]);
    const few = roundOf(THREE, [[1], [1, 3], [1, 3, 4]]).round;
    expect(few.blocks[0]!.lots.map(({ k, nth }) => few.games(k)[nth]!).toSorted()).toEqual([1, 3, 4]);
  });

  test("on a phone a group with three words shows as many as its blade has room for", () => {
    const side = roundOf(THREE, BEST, true).round as Side;
    expect(side.frame.best[0]).toHaveLength(12);
    expect(new Set(side.fan.covers()).size).toBe(6);
    expect(new Set(side.rising).size).toBe(side.rising.length);
  });

  test("each travels to its place on the tower of its word, and none appears, leaves or jumps on the way", () => {
    // All other groups are there, too, and have games of their own.
    const words = ROUND_OF_WORDS.filter(({ at }) => at < from + 3 || at >= landCalled("choices-and-endings")!.to);
    const { round, seenAt } = roundOf(words, words.map(({ at }, k) => BEST[at - from] ?? Array.from({ length: 15 }, (_, nth) => 10_000 + k * 20 + nth)));
    round.wheel.put(from + 1);
    round.jumps(COLUMNS);
    const { lots } = round.blocks.find(({ land }) => land.name === "Choices and endings")!;
    expect(lots.some(({ nth }) => nth > 0)).toBe(true);
    // A game that several words have stands on more than one tower in the end.
    const games = lots.filter(({ nth }) => nth < 5).map(({ k, nth }) => round.games(k)[nth]!).filter((game) => game < 1000);
    expect(games.length).toBeGreaterThan(2);
    const STEPS = 200;
    let last = seenAt(COLUMNS);
    for (let step = 1; step <= STEPS; step += 1) {
      const next = seenAt(COLUMNS + ((WHEELS - COLUMNS) * step) / STEPS);
      for (const game of games) {
        const [a, b] = [last.get(game), next.get(game)];
        expect(b, `${game} at ${step}`).toBeDefined();
        expect(b!.alpha, `${game} at ${step}`).toBeGreaterThan(0.9);
        expect(Math.hypot(a!.x - b!.x, a!.y - b!.y), `${game} at ${step}`).toBeLessThan(12);
        expect(Math.abs(a!.w - b!.w), `${game} at ${step}`).toBeLessThan(3);
      }
      last = next;
    }
  });
});
