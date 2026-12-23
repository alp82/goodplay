import type { Side } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { wholeScore } from "../../core/scoring/words.ts";

/** How many cells of the wall a cover is wide and high. */
export type CoverSize = 1 | 2 | 3 | 4;

/**
 * At each of these scores a cover grows by one size. The points come from the
 * real catalog, so that about ten in a hundred covers of a usual page are big
 * and only a handful are the biggest. Critics spread like the score of both.
 * Players give more very high scores: 101 games have 90 from them, against 8
 * from critics. With the same points their best games would all be giants.
 */
export const GROWS_AT: Record<Side, readonly [number, number, number]> = {
  critics: [80, 85, 90],
  both: [80, 85, 90],
  players: [82, 88, 94],
};

type Scored = Pick<GameCard, "combined" | "critics" | "players">;

/**
 * The size a game's score gives its cover. For both sides, a game with only
 * one of them has half a score, so its cover hangs one size smaller than that
 * number would give it. For one side only its own number counts. Without a
 * score it is as small as a game below the first step, because an unknown
 * game must not look better than a known one.
 */
export function coverSize(game: Scored, side: Side): CoverSize {
  const { combined, critics, players } = game;
  const score = side === "both" ? (combined ?? critics ?? players) : game[side];
  if (score === null) return 1;
  const steps = GROWS_AT[side].filter((points) => wholeScore(score) >= points).length;
  return (1 + (side === "both" && combined === null ? Math.max(0, steps - 1) : steps)) as CoverSize;
}

/**
 * Puts the first of the biggest covers in front, for a wall whose order nobody
 * asked for. For one side the same game leads as for both, unless it hangs far
 * behind the biggest there: it should grow or shrink in its place.
 */
export function biggestFirst<Game extends Scored>(games: Game[], side: Side): Game[] {
  const biggest = (by: Side) => Math.max(...games.map((game) => coverSize(game, by)));
  const usual = games.find((game) => coverSize(game, "both") === biggest("both"));
  const stays = usual && coverSize(usual, side) >= biggest(side) - 1;
  const lead = stays ? usual : games.find((game) => coverSize(game, side) === biggest(side));
  return lead ? [lead, ...games.filter((game) => game !== lead)] : games;
}

/**
 * The rule in the words that fit the covers it stands above. A page where no
 * cover has grown must not talk about big ones.
 */
export function sizeRuleText(games: Scored[], side: Side): string {
  const [first, second, third] = GROWS_AT[side];
  const grown = games.some((game) => coverSize(game, side) > 1);
  if (side !== "both") {
    const missing = games.filter((game) => game[side] === null).length;
    if (missing === games.length) return `${side === "critics" ? "Critics" : "Players"} haven't scored these games yet, so all covers are the same size.`;
    if (!grown) return `Covers grow from ${first} points from ${side}. None of these games is there yet, so all are the same size.`;
    const rule = `Covers grow at ${first}, ${second} and ${third} points from ${side}`;
    return missing > 0 ? `${rule}, and stay small without a score from them.` : `${rule}.`;
  }
  const half = games.some((game) => game.combined === null && (game.critics ?? game.players) !== null);
  if (!grown) {
    if (!half && games.every((game) => game.combined === null)) return "Nobody has scored these games yet, so all covers are the same size.";
    const start = half ? `Covers grow from ${first} points, or from ${second} with only critics or only players.` : `Covers grow from ${first} points.`;
    return `${start} None of these games is there yet, so all are the same size.`;
  }
  const rule = `Covers grow at ${first}, ${second} and ${third} points`;
  return half ? `${rule}. A game with only critics or only players starts at ${second}.` : `${rule}.`;
}
