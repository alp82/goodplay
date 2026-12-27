import { OPEN_AT, OPEN_AT_LOW, WALL_AT } from "./look.ts";
import { type Hall, Loop } from "./loop.ts";
import type { Round } from "./round.ts";
import { FIVE, GAP, headOf, MANY } from "./sizes.ts";

/** How many rows of covers a wall may have where only whole ones hang: more than three only in a narrow, high window. */
const ROWS = [3, 4, 5, 6];
/** So much larger than in the open tower covers are before the wall … */
const BEFORE_WALL = 1.3;
/** … and how much smaller or larger they may get at most to fill the sky with whole rows. */
const [SMALLER, LARGER] = [0.8, 1.2];
/** What stays free between the page's head and the highest row. A cover under a hand grows into it. */
const AIR = 14;

/** How wide a cover of the open tower is, before anything makes it larger. */
export function openTileOf({ play: { wide, tall }, look: { s }, isLow }: Round): number {
  const high = tall * (isLow ? OPEN_AT_LOW : OPEN_AT) - 92 - 4 * s;
  const rows = isLow ? 2 : 3;
  return Math.min((high * 0.75) / (rows + (rows - 1) * GAP * 0.75), (wide * 0.6) / (FIVE + (FIVE - 1) * GAP));
}
/** How many whole rows fill the sky before the wall, between the page's head and the edge, and how wide their covers are. There are as many as change those least. Where only two fit, covers stay as large as in the open tower. */
export function wholeRows(round: Round): { rows: number; tile: number } {
  const { isLow, play: { wide, tall }, look: { s } } = round;
  const tile = openTileOf(round) * (isLow ? 1 : BEFORE_WALL);
  if (isLow) return { rows: 2, tile };
  const free = tall * WALL_AT - 4 * s - headOf(wide) - AIR * s;
  const fits = ROWS.map((rows) => ({ rows, by: free / (rows / 0.75 + (rows - 1) * GAP) / tile }));
  const change = (by: number) => (by < SMALLER ? Infinity : Math.abs(Math.log(by)));
  const { rows, by } = fits.reduce((best, one) => (change(one.by) < change(best.by) ? one : best));
  return { rows, tile: tile * Math.min(by, LARGER) };
}

/** In how many rows so many games stand. */
export const rowsOf = ({ isLow }: Round, games: number): number => (games <= 3 ? 1 : isLow || games <= 8 ? 2 : 3);

/** How a wall of so many games lies in this window, with as many rows above the third as hang there whole, up to `most`. There are never so many that a round gets shorter than the window. */
export function hallOf(round: Round, games: number, most: number): Hall {
  const [{ isLow, play: { wide } }, whole] = [round, wholeRows(round)];
  const [rows, shows] = [rowsOf(round, games), wide / (whole.tile * (1 + GAP))];
  const free = Math.min(rows + most, whole.rows, Math.floor(games / (shows + 1)));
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

/** Which row that is, from below, if one counts from above. A wall with fewer rows ends with its lowest. */
export const lineOf = (loop: Loop, row: number): number => Math.max(0, loop.rows + loop.above - 1 - row);
