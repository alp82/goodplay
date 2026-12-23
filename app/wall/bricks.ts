import { room } from "./letters.ts";

/** For how wide a wall its words are laid, in pixels. They stretch where there is more room. */
const WALLS = {
  wide: { width: 610, rows: 2, first: 21, small: 11.6, frame: 62 },
  narrow: { width: 356, rows: 3, first: 14.6, small: 10.2, frame: 48 },
} as const;
export type BrickScreen = keyof typeof WALLS;
export const BRICK_SCREENS = Object.keys(WALLS) as BrickScreen[];
/** The second word of the first row, next to the first one. */
const SECOND = 0.76;

/**
 * Lays words as bricks, in full rows without holes. The first word is the
 * biggest, with the first other one beside it that fits. What doesn't fit
 * stays out. The widths of a letter and of the frame around a word are those
 * in the styles, so change both together.
 */
export function rowsOf<Word extends { text: string }>(words: Word[], screen: BrickScreen): Word[][] {
  const { width, rows, first, small, frame } = WALLS[screen];
  const long = (word: Word, letter: number) => room(word.text) * letter + frame;
  const [biggest, ...left] = words;
  if (!biggest) return [];
  const beside = left.findIndex((word) => long(biggest, first) + long(word, first * SECOND) <= width);
  const laid = [[biggest, ...(beside < 0 ? [] : left.splice(beside, 1))]];
  while (laid.length < rows && left.length > 0) {
    const row: Word[] = [];
    let used = 0;
    for (const word of [...left]) {
      if (row.length > 0 && used + long(word, small) > width) continue;
      used += long(word, small);
      row.push(word);
      left.splice(left.indexOf(word), 1);
    }
    laid.push(row);
  }
  return laid;
}
