import type { GameCard } from "../../core/catalog/search.ts";
import { wholeScore } from "../../core/scoring/words.ts";

/**
 * How many cells of the wall a cover is wide and high. The points come from
 * the real catalog: about one game in seven with a score reaches 80, two in a
 * hundred reach 85, and only a handful reach 90.
 */
export type CoverSize = 1 | 2 | 3 | 4;

/** At each of these scores a cover grows by one size. */
export const GROWS_AT = [80, 85, 90] as const;

type Scored = Pick<GameCard, "combined" | "critics" | "players">;

/**
 * The size a game's score gives its cover. With only critics or only players
 * there is half a score, so the cover hangs one size smaller than that number
 * would give it. Without any score it is as small as a game below the first
 * step, because an unknown game must not look better than a known one.
 */
export function coverSize({ combined, critics, players }: Scored): CoverSize {
  const score = combined ?? critics ?? players;
  if (score === null) return 1;
  const steps = GROWS_AT.filter((points) => wholeScore(score) >= points).length;
  return (1 + (combined === null ? Math.max(0, steps - 1) : steps)) as CoverSize;
}

/**
 * The rule in the words that fit the covers it stands above. A page where no
 * cover has grown must not talk about big ones.
 */
export function sizeRuleText(games: Scored[]): string {
  const [first, second, third] = GROWS_AT;
  const half = games.some((game) => game.combined === null && (game.critics ?? game.players) !== null);
  if (games.every((game) => coverSize(game) === 1)) {
    if (!half && games.every((game) => game.combined === null)) return "Nobody has scored these games yet, so all covers are the same size.";
    const start = half ? `Covers grow from ${first} points, or from ${second} with only critics or only players.` : `Covers grow from ${first} points.`;
    return `${start} None of these games is there yet, so all are the same size.`;
  }
  const rule = `Covers grow at ${first}, ${second} and ${third} points.`;
  return half ? `${rule} With only critics or only players, they stay one size smaller.` : rule;
}
