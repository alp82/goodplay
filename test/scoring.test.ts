import { describe, expect, test } from "vitest";
import { fitScoreModel, scoreGame, type ScoreModel, type ScoreStatistics, type SourceValue } from "../core/scoring/score.ts";

const AVERAGE_70: ScoreModel = {
  averages: { "igdb:critics": 70, "igdb:players": 70, "steam:players": 80 },
  steamCalibration: [[0, 0], [100, 100]],
};

const critics = (value: number, votes: number): SourceValue => ({ source: "igdb", audience: "critics", value, votes });
const players = (value: number, votes: number): SourceValue => ({ source: "igdb", audience: "players", value, votes });
const steam = (value: number, votes: number): SourceValue => ({ source: "steam", audience: "players", value, votes });

describe("the combined score", () => {
  test("counts critics half and players half, however many sources each has", () => {
    const score = scoreGame([critics(90, 1e8), players(70, 1e8), steam(60, 1e8)], AVERAGE_70)!;
    expect(score.state).toBe("complete");
    expect(score.critics.score).toBeCloseTo(90, 2);
    expect(score.players.score).toBeCloseTo(65, 2);
    expect(score.combined).toBeCloseTo(77.5, 2);
  });

  test("pulls a score with few votes toward the average", () => {
    // 5 reviews of 90 and 5 average ones at 70.
    expect(scoreGame([critics(90, 5)], AVERAGE_70)!.critics.score).toBeCloseTo(80);
    const few = scoreGame([players(100, 10)], AVERAGE_70)!.players.score!;
    const many = scoreGame([players(100, 1000)], AVERAGE_70)!.players.score!;
    expect(few).toBeCloseTo(80);
    expect(many).toBeGreaterThan(99);
  });

  test("pulls a bad score up as much as a good one down", () => {
    expect(scoreGame([critics(50, 5)], AVERAGE_70)!.critics.score).toBeCloseTo(60);
  });

  test("shows no combined number when a side is missing", () => {
    expect(scoreGame([players(95, 5000)], AVERAGE_70)).toMatchObject({
      state: "players-only", combined: null, critics: { state: "missing", score: null, votes: 0 },
    });
    expect(scoreGame([critics(95, 50)], AVERAGE_70)).toMatchObject({
      state: "critics-only", combined: null, players: { state: "missing" },
    });
  });

  test("shows no combined number when a side has too few votes, and says how many there are", () => {
    expect(scoreGame([critics(95, 2), players(90, 500)], AVERAGE_70)).toMatchObject({
      state: "players-only", combined: null, critics: { state: "too-few-votes", score: null, votes: 2 },
    });
    expect(scoreGame([critics(95, 1), players(90, 3)], AVERAGE_70)).toMatchObject({
      state: "too-few-votes", combined: null, rank: null,
    });
  });

  test("a source with too few votes doesn't drag its side down", () => {
    const score = scoreGame([steam(95, 400_000), players(20, 3)], AVERAGE_70)!;
    expect(score.players.score).toBeCloseTo(95, 0);
    // The score doesn't rest on the three votes, so they aren't counted as its votes.
    expect(score.players.votes).toBe(400_000);
    expect(score.sources.map((source) => source.counted !== null)).toEqual([true, false]);
  });

  test("hears the longer of the two lists of critics, and IGDB's when they are as long", () => {
    const table = (value: number, votes: number): SourceValue => ({ source: "wikipedia", audience: "critics", value, votes });
    const heard = (...values: SourceValue[]) => {
      const { critics: side, sources } = scoreGame(values, AVERAGE_70)!;
      return { state: side.state, votes: side.votes, from: sources.map(({ source }) => source) };
    };
    expect(heard(critics(90, 7), table(50, 6))).toEqual({ state: "scored", votes: 7, from: ["igdb"] });
    expect(heard(critics(90, 7), table(50, 7))).toEqual({ state: "scored", votes: 7, from: ["igdb"] });
    expect(heard(critics(90, 7), table(50, 8))).toEqual({ state: "scored", votes: 8, from: ["wikipedia"] });
    // Two and two may be the same two people, so they don't make four.
    expect(heard(critics(90, 2), table(50, 2))).toEqual({ state: "too-few-votes", votes: 2, from: ["igdb"] });
    expect(heard(table(50, 2), steam(80, 500))).toEqual({ state: "too-few-votes", votes: 2, from: ["wikipedia", "steam"] });
  });

  test("has nothing to say about a game nobody rated", () => {
    expect(scoreGame([], AVERAGE_70)).toBeNull();
  });

  test("a missing side counts as what the other one makes likely", () => {
    // Players find it 20 better than average, so critics would probably find it 13 better.
    const loved = scoreGame([players(90, 1e6)], AVERAGE_70)!;
    expect(loved.rank).toBeCloseTo((90 + 83) / 2, 1);
    expect(scoreGame([critics(50, 1e6)], AVERAGE_70)!.rank).toBeCloseTo((50 + 57) / 2, 1);
    const both = scoreGame([critics(88, 1e6), players(90, 1e6)], AVERAGE_70)!;
    expect(both.rank).toBeGreaterThan(loved.rank!);
  });

  test("few votes stand closer to the average in the order than in the score", () => {
    const [few, many] = [20, 2000].map((votes) => scoreGame([critics(90, votes / 4), players(90, votes)], AVERAGE_70)!);
    expect(few!.combined).toBeCloseTo(80);
    expect(few!.rank).toBeCloseTo(70 + 10 * (2 / 3));
    expect(many!.combined! - many!.rank!).toBeLessThan(0.2);
  });

  test("the source with more votes says more about its side", () => {
    // 20 votes weigh half as much as very many do.
    expect(scoreGame([players(90, 20), steam(50, 1e9)], AVERAGE_70)!.players.score).toBeCloseTo((80 * 0.5 + 50) / 1.5, 1);
  });
});

describe("what is measured over all games", () => {
  test("uses the measured averages once enough games are known", () => {
    const few: ScoreStatistics = { sources: { "igdb:critics": { games: 10, mean: 55 } }, matched: null };
    const many: ScoreStatistics = { sources: { "igdb:critics": { games: 5000, mean: 72.4 } }, matched: null };
    expect(fitScoreModel(few).averages["igdb:critics"]).toBe(70);
    expect(fitScoreModel(many).averages["igdb:critics"]).toBe(72.4);
  });

  // At each quantile, what Steam and IGDB say about the games that have both.
  const steamShares = [50, 60, 70, 80, 90, 94, 96, 97, 98];
  const ratings = [55, 62, 66, 72, 78, 83, 87, 89, 92];

  test("a share of positive reviews counts as the rating that as many games reach", () => {
    const model = fitScoreModel({
      sources: { "steam:players": { games: 5000, mean: 85 } }, matched: { games: 4000, steam: steamShares, igdb: ratings },
    });
    const score = (value: number) => scoreGame([steam(value, 1e9)], model)!.players.score!;
    steamShares.forEach((share, index) => expect(score(share)).toBeCloseTo(ratings[index]!, 3));
    expect(score(85)).toBeCloseTo(75, 3);
    expect(score(0)).toBeCloseTo(0, 3);
    expect(score(100)).toBeCloseTo(100, 3);
    const rising = Array.from({ length: 101 }, (_, share) => score(share));
    expect(rising).toEqual(rising.toSorted((a, b) => a - b));
  });

  test("copes with many games that share one value", () => {
    const model = fitScoreModel({
      sources: {}, matched: { games: 4000, steam: [50, 60, 70, 80, 90, 95, 100, 100, 100], igdb: ratings },
    });
    expect(scoreGame([steam(100, 1e9)], model)!.players.score).toBeCloseTo(87, 1);
    expect(scoreGame([steam(97.5, 1e9)], model)!.players.score).toBeCloseTo(85, 1);
  });

  test("doesn't take a share for a rating while too few games have both sources", () => {
    const model = fitScoreModel({ sources: {}, matched: { games: 12, steam: steamShares, igdb: ratings } });
    const score = (value: number) => scoreGame([steam(value, 1e9)], model)!.players.score!;
    expect(score(95)).toBeGreaterThan(80);
    expect(score(95)).toBeLessThan(88);
    expect(model).toEqual(fitScoreModel({ sources: {}, matched: null }));
  });
});
