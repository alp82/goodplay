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
