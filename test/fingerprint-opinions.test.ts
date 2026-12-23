import { describe, expect, test } from "vitest";
import type { Judgement } from "../core/fingerprint/answer.ts";
import { findCareless, type NamedAnswer } from "../core/fingerprint/care.ts";
import { settle } from "../core/fingerprint/settle.ts";
import { madeUpJudgement, madeUpList } from "../made-up/fingerprints.ts";

const list = madeUpList();
const says = (traits: Judgement["traits"], more: Partial<Judgement> = {}): Judgement => ({ knows: "well", traits, unknown: [], ...more });
const settled = (...judgements: Judgement[]) => settle(list, judgements)!;

describe("settling several answers", () => {
  test("one answer stands as it is", () => {
    const one = says({ "creatures.birds": 7, "house.cellar": true, "weather.seasons": ["winter"] }, { unknown: ["house.rent"] });
    expect(settled(one)).toEqual({ traits: one.traits, unknown: ["house.rent"], answers: 1, clashes: [], disputed: false });
  });

  test("a score is the middle one, or halfway between two", () => {
    const [low, high, higher] = [2, 7, 8].map((value) => says({ "creatures.birds": value }));
    expect(settled(high!, higher!).traits).toEqual({ "creatures.birds": 7.5 });
    expect(settled(low!, higher!, high!).traits).toEqual({ "creatures.birds": 7 });
    // Not written down is a zero, and it counts like any other score.
    expect(settled(low!, says({})).traits).toEqual({ "creatures.birds": 1 });
    expect(settled(high!, says({}), says({})).traits).toEqual({});
  });

  test("a flag needs more than half, and stays unknown when it is exactly half", () => {
    const [yes, no] = [says({ "house.cellar": true }), says({})];
    expect(settled(yes, yes).traits).toEqual({ "house.cellar": true });
    expect(settled(yes, no)).toMatchObject({ traits: {}, unknown: ["house.cellar"] });
    expect(settled(yes, no, yes)).toMatchObject({ traits: { "house.cellar": true }, unknown: [] });
    expect(settled(yes, no, no)).toMatchObject({ traits: {}, unknown: [] });
  });

  test("each choice is counted by itself", () => {
    const seasons = (...chosen: string[]) => says(chosen.length > 0 ? { "weather.seasons": chosen } : {});
    expect(settled(seasons("spring", "winter"), seasons("winter")).traits).toEqual({ "weather.seasons": ["winter"] });
    expect(settled(seasons("spring", "winter"), seasons("winter"), seasons("spring", "summer")).traits).toEqual({ "weather.seasons": ["spring", "winter"] });
    expect(settled(seasons("spring"), seasons("winter"))).toMatchObject({ traits: {}, unknown: ["weather.seasons"] });
    expect(settled(seasons("spring"), seasons(), seasons())).toMatchObject({ traits: {}, unknown: [] });
  });

  test("a choice made beside unknown counts for itself and says nothing about the others", () => {
    const certain = says({ "weather.seasons": ["winter"] }, { unknown: ["weather.seasons"] });
    expect(settled(certain)).toMatchObject({ traits: { "weather.seasons": ["winter"] }, unknown: ["weather.seasons"] });
    expect(settled(certain, says({ "weather.seasons": ["spring", "winter"] }))).toMatchObject({
      traits: { "weather.seasons": ["spring", "winter"] }, unknown: [], clashes: [],
    });
    expect(settled(certain, says({}))).toMatchObject({ traits: {}, unknown: ["weather.seasons"], clashes: [] });
  });

  test("who can't judge a trait has no say in it, and nobody makes a zero out of unknown", () => {
    const unsure = says({}, { unknown: ["creatures.birds"] });
    expect(settled(says({ "creatures.birds": 8 }), unsure)).toMatchObject({ traits: { "creatures.birds": 8 }, unknown: [], clashes: [] });
    expect(settled(unsure, unsure)).toMatchObject({ traits: {}, unknown: ["creatures.birds"] });
  });

  test("who barely knows the game doesn't count", () => {
    const guess = says({ "creatures.birds": 1 }, { knows: "barely" });
    expect(settled(guess, says({ "creatures.birds": 9 }))).toMatchObject({ traits: { "creatures.birds": 9 }, answers: 1 });
    expect(settle(list, [guess, guess])).toBeNull();
    expect(settle(list, [])).toBeNull();
  });
});

describe("a clash", () => {
  test("is five points, a flag that only one sees, or choices without anything in common", () => {
    const first = says({ "creatures.birds": 9, "weather.storm": 6, "house.cellar": true, "weather.seasons": ["spring", "summer"] });
    const second = says({ "creatures.birds": 4, "weather.storm": 2, "weather.seasons": ["summer"], "creatures.talking": true });
    expect(settled(first, second).clashes).toEqual(["creatures.birds", "creatures.talking", "house.cellar"]);
    expect(settled(says({ "weather.seasons": ["spring"] }), says({ "weather.seasons": ["winter"] })).clashes).toEqual(["weather.seasons"]);
  });

  test("sends the game to a third writer from one in twenty of what either of them found", () => {
    const [trait] = list.traits.values();
    const long = (count: number) => {
      const traits = new Map(Array.from({ length: count }, (_, index) => [`many.t${index}`, { ...trait!, address: `many.t${index}` }]));
      const agreed = Object.fromEntries([...traits.keys()].map((address) => [address, 7]));
      return settle({ ...list, traits }, [says(agreed), says({ ...agreed, "many.t0": 1 })])!;
    };
    expect(long(20)).toMatchObject({ clashes: ["many.t0"], disputed: true });
    expect(long(21)).toMatchObject({ clashes: ["many.t0"], disputed: false });
  });

  test("among three answers is decided", () => {
    const [yes, no] = [says({ "house.cellar": true }), says({})];
    expect(settled(yes, no).disputed).toBe(true);
    expect(settled(yes, no, yes)).toMatchObject({ disputed: false, clashes: [] });
  });
});

describe("careless writers", () => {
  const answers = (writer: string, count: number, judge: (game: number) => Judgement, from = 1): NamedAnswer[] =>
    Array.from({ length: count }, (_, index) => ({ gameId: from + index, game: `${from + index} Game`, writer, invented: 0, ...judge(from + index) }));
  const honest = (writer: string, count = 40, from = 1) => answers(writer, count, (game) => madeUpJudgement(list, game, writer), from);
  const crowd = [...honest("anna", 40, 1), ...honest("ben", 40, 41), ...honest("cleo", 40, 81)];
  const same = says({ "creatures.birds": 7, "weather.storm": 4, "house.cellar": true });

  test("aren't seen where everybody works properly", () => {
    expect(findCareless(list, crowd, [...honest("anna", 30), ...honest("ben", 30)])).toEqual([]);
  });

  test("give nearly the same answer for different games", () => {
    const lazy = answers("dan", 20, (game) => (game % 2 ? same : says({ ...same.traits, "creatures.birds": 8 })));
    expect(findCareless(list, [...crowd, ...lazy])[0]).toEqual({
      writer: "dan", reason: "20 of the last 20 answers are nearly the same as another one, such as 1 Game and 2 Game.",
    });
    // Two sequels among many games are no sign of anything, and neither are a few answers.
    expect(findCareless(list, [...crowd, ...honest("dan", 38, 200), ...answers("dan", 2, () => same)])).toEqual([]);
    expect(findCareless(list, answers("dan", 5, () => same))).toEqual([]);
  });

  test("always use the same number", () => {
    const flat = honest("dan", 40, 200).map((answer) => ({
      ...answer, traits: Object.fromEntries(Object.entries(answer.traits).map(([address, value]) => [address, typeof value === "number" ? 5 : value])),
    }));
    expect(findCareless(list, [...crowd, ...flat]).map(({ reason }) => reason)).toContain("100% of the scores are a 5.");
  });

  test("fill in little, or barely know what the others know", () => {
    const short = honest("dan", 40, 200).map((answer) => ({ ...answer, knows: "well" as const, traits: Object.fromEntries(Object.entries(answer.traits).slice(0, 1)) }));
    expect(findCareless(list, [...crowd, ...short]).map(({ reason }) => reason)).toContainEqual(expect.stringMatching(/^An answer fills in 1 traits, and those of the others \d\.$/));
    const shy = honest("dan", 40, 200).map((answer, index) => (index % 2 ? { ...answer, knows: "barely" as const } : answer));
    expect(findCareless(list, [...crowd, ...shy])[0]!.reason).toMatch(/^5\d% of the games are barely known, and \d% of those of the others\.$/);
  });

  test("invent choices, and a few of those are normal", () => {
    const inventing = (often: number) => honest("dan", 40, 200).map((answer, index) => ({ ...answer, invented: index % often === 0 ? 3 : 0 }));
    expect(findCareless(list, [...crowd, ...inventing(2)])).toEqual([{ writer: "dan", reason: "An answer names 1.5 choices on average that are not in the list." }]);
    expect(findCareless(list, [...crowd, ...inventing(10)])).toEqual([]);
  });

  test("stand alone on games that others judged too", () => {
    const shared = ["anna", "ben", "cleo"].flatMap((writer) => honest(writer, 20));
    const alone = honest("dan", 20, 500).map((answer, index) => ({ ...answer, gameId: index + 1 }));
    const warnings = findCareless(list, [...crowd, ...honest("dan", 40, 200)], [...shared, ...alone]);
    expect(warnings.map(({ writer }) => writer)).toEqual(["dan"]);
    expect(warnings[0]!.reason).toMatch(/times as far off as usual\.$/);
  });
});
