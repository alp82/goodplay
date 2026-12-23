import { type Audience, ruleOf, type Source, SOURCES, type VoteRule, votingSources } from "../sources.ts";

/** One source's opinion of one game: what is known before any judgement about it. */
export interface SourceValue {
  source: Source;
  audience: Audience;
  /** 0 to 100, straight from the raw value and its scale. */
  value: number;
  votes: number;
}

export type SourceKey = `${Source}:${Audience}`;

/** Every side that a source speaks for, with what its votes are worth. The numbers are in core/sources.ts. */
export const RULES = votingSources.flatMap((source) =>
  (["critics", "players"] as const).flatMap((audience): ({ key: SourceKey; source: Source; audience: Audience } & VoteRule)[] => {
    const rule = ruleOf({ source, audience });
    return rule ? [{ key: `${source}:${audience}`, source, audience, ...rule }] : [];
  }),
);

/** How much of what one side finds a game better than average the other does too. Measured on the games that both have scored. */
const SHARED = 0.65;

const ENOUGH_GAMES_FOR_AVERAGE = 50;
const ENOUGH_GAMES_FOR_CALIBRATION = 500;

/** Where a source's values stand among its games, measured at these shares of them. */
export const QUANTILES = [0.02, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.98];

/**
 * Pairs of a share of positive Steam reviews and the IGDB player rating that
 * as many games stay below, in rising order.
 */
type Calibration = [steam: number, rating: number][];

/** What is measured over all games and then held fixed while each game is scored. */
export interface ScoreModel {
  averages: Partial<Record<SourceKey, number>>;
  /**
   * The share of positive Steam reviews runs higher than an average rating
   * does, so without this every game on Steam would beat its equals elsewhere.
   */
  steamCalibration: Calibration;
}

/** Sources that only say which of their votes are positive. */
type ShareSource = { [Id in Source]: (typeof SOURCES)[Id]["votes"]["scale"] extends "share" ? Id : never }[Source];

/** Where the model has the calibration of each. One more has to be measured like Steam's, or its games would beat their equals elsewhere. */
const CALIBRATIONS: Record<ShareSource, "steamCalibration"> = { steam: "steamCalibration" };

/** Measured on 5,000 well-known games in December 2026. Used until enough games are known to measure it. */
const ASSUMED_CALIBRATION: Calibration = [
  [0, 0], [49, 47], [59, 55], [67, 61], [78, 68], [87, 74], [93, 80], [96, 84], [97, 87], [98, 90], [100, 100],
];

export interface ScoreStatistics {
  /** Over the games with enough votes. */
  sources: Partial<Record<SourceKey, { games: number; mean: number }>>;
  /** Over the games that have enough votes in both player sources: their values at each of the quantiles. */
  matched: { games: number; steam: number[]; igdb: number[] } | null;
}

export function fitScoreModel(statistics: ScoreStatistics): ScoreModel {
  const averages: ScoreModel["averages"] = {};
  for (const { key, assumedAverage } of RULES) {
    const measured = statistics.sources[key];
    averages[key] = measured && measured.games >= ENOUGH_GAMES_FOR_AVERAGE ? measured.mean : assumedAverage;
  }
  const { matched } = statistics;
  if (!matched || matched.games < ENOUGH_GAMES_FOR_CALIBRATION) return { averages, steamCalibration: ASSUMED_CALIBRATION };
  const measured = matched.steam.map((share, index): [number, number] => [share, matched.igdb[index]!]);
  return { averages, steamCalibration: [[0, 0], ...measured, [100, 100]] };
}

export type SideState = "scored" | "too-few-votes" | "missing";

export interface Side {
  state: SideState;
  /** 0 to 100, only when the state is "scored". */
  score: number | null;
  votes: number;
}

export interface CountedSource extends SourceValue {
  /** What the source adds to its side, or null when it has too few votes to count. */
  counted: number | null;
}

export type ScoreState = "complete" | "critics-only" | "players-only" | "too-few-votes";

export interface GameScore {
  state: ScoreState;
  /** Only when both critics and players have spoken. */
  combined: number | null;
  critics: Side;
  players: Side;
  /**
   * For sorting only, never shown. A missing side counts as what the other one
   * makes likely, so a classic that no critic of today has reviewed stands where
   * its players put it, a little closer to the average. And few votes are pulled
   * to the average once more: among the highest of many scores, those from few
   * votes are mostly there by luck.
   */
  rank: number | null;
  sources: CountedSource[];
}

/** Critics count half and players half, however many sources each side has. */
export function scoreGame(values: SourceValue[], model: ScoreModel): GameScore | null {
  if (values.length === 0) return null;
  const sources = withOneListOfCritics(values).map((value) => ({ ...value, counted: countedValue(value, model) }));
  const critics = scoreSide(sources, "critics");
  const players = scoreSide(sources, "players");
  const combined =
    critics.score !== null && players.score !== null ? (critics.score + players.score) / 2 : null;
  return { state: scoreState(critics, players), combined, critics, players, rank: rankOf(critics.score, players.score, sources, model), sources };
}

function rankOf(critics: number | null, players: number | null, sources: CountedSource[], model: ScoreModel): number | null {
  if (critics === null && players === null) return null;
  const [ofCritics, ofPlayers] = [averageSide("critics", model), averageSide("players", model)];
  const likely = (critics ?? ofCritics + SHARED * ((players ?? ofPlayers) - ofPlayers)) + (players ?? ofPlayers + SHARED * ((critics ?? ofCritics) - ofCritics));
  const usual = ofCritics + ofPlayers;
  const heard = sources.reduce((sum, source) => sum + (source.counted === null ? 0 : source.votes / averageVotesOf(source)), 0);
  return (usual + (likely - usual) * (heard / (heard + 1))) / 2;
}

/**
 * IGDB's critics and those in Wikipedia's table are mostly the same people, so
 * only the longest list is heard. It agrees better with what players think, and
 * a page that names twelve critics shouldn't count seven others.
 */
function withOneListOfCritics(values: SourceValue[]): SourceValue[] {
  const lists = votingSources.flatMap((source) => values.filter((value) => value.source === source && value.audience === "critics"));
  const [heard] = lists.toSorted((a, b) => b.votes - a.votes);
  return values.filter((value) => value.audience !== "critics" || value === heard);
}

function countedValue(value: SourceValue, model: ScoreModel): number | null {
  const rule = ruleOf(value);
  if (!rule || value.votes < rule.minimumVotes) return null;
  const usual = model.averages[`${value.source}:${value.audience}`] ?? rule.assumedAverage;
  const pulled =
    (value.value * value.votes + usual * rule.averageVotes) / (value.votes + rule.averageVotes);
  return hasShares(value.source) ? calibrate(pulled, model[CALIBRATIONS[value.source]]) : pulled;
}

const hasShares = (source: Source): source is ShareSource => source in CALIBRATIONS;

function calibrate(value: number, calibration: Calibration): number {
  const upper = calibration.findIndex(([share]) => share >= value);
  if (upper <= 0) return upper === 0 ? 0 : 100;
  const [lowShare, lowRating] = calibration[upper - 1]!;
  const [highShare, highRating] = calibration[upper]!;
  return lowRating + ((value - lowShare) / (highShare - lowShare)) * (highRating - lowRating);
}

function scoreSide(sources: CountedSource[], audience: Audience): Side {
  const side = sources.filter((source) => source.audience === audience);
  const counted = side.filter((source) => source.counted !== null);
  if (counted.length > 0) {
    return { state: "scored", score: average(counted), votes: votesOf(counted) };
  }
  return { state: side.length > 0 ? "too-few-votes" : "missing", score: null, votes: votesOf(side) };
}

function scoreState(critics: Side, players: Side): ScoreState {
  if (critics.score !== null && players.score !== null) return "complete";
  if (critics.score !== null) return "critics-only";
  if (players.score !== null) return "players-only";
  return "too-few-votes";
}

function averageSide(audience: Audience, model: ScoreModel): number {
  // IGDB's players are the scale that Steam is brought to, so they stand for all players.
  return model.averages[`igdb:${audience}`] ?? SOURCES.igdb.votes[audience].assumedAverage;
}

function votesOf(sources: SourceValue[]): number {
  return sources.reduce((sum, source) => sum + source.votes, 0);
}

/** A source that doesn't speak for a side would weigh nothing there. */
const averageVotesOf = (value: SourceValue): number => ruleOf(value)?.averageVotes ?? Infinity;

/** Of what each source counts as. The more votes a source has beside its average ones, the more it weighs. */
function average(sources: CountedSource[]): number {
  const weights = sources.map((source) => source.votes / (source.votes + averageVotesOf(source)));
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  return sources.reduce((sum, { counted }, index) => sum + counted! * weights[index]!, 0) / all;
}
