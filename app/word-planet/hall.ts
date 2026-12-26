import { WALL } from "./groups.ts";
import { type Hall, Loop } from "./loop.ts";
import type { Round } from "./round.ts";
import { GAP, MANY } from "./sizes.ts";

/** In how many rows so many games stand. */
export const rowsOf = ({ isLow }: Round, games: number): number => (games <= 3 ? 1 : isLow || games <= 8 ? 2 : 3);

/** How a wall of so many games lies in this window, with as many rows above the third as it holds, up to `most`. There are never so many that a round gets shorter than the window. */
export function hallOf(round: Round, games: number, most: number): Hall {
  const { y, r, s } = round.at(WALL);
  const { wallTile, isLow, play: { wide } } = round;
  const [rows, shows] = [rowsOf(round, games), wide / (wallTile * (1 + GAP))];
  const free = Math.min(rows + most, Math.ceil((y - r - 4 * s) / (wallTile / 0.75 + wallTile * GAP)), Math.floor(games / (shows + 1)));
  return { games, rows, shows, above: isLow || games < MANY ? 0 : Math.max(0, free - rows) };
}

/** The round of a word's wall, also when nobody has looked at it yet. */
export function loopOf(round: Round, k: number): Loop {
  const known = round.rolled(k)?.loop;
  if (known) return known;
  const loop = new Loop();
  loop.lays(round.hall(round.countOf(k), 3));
  return loop;
}
