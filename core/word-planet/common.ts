import { NONE } from "./address.ts";
import { LIST } from "./address.ts";
import { ABOUT, HAS, KNOWN, type Order } from "./strength.ts";

/** So many places a further game of a series comes behind its own, and at most so many times. */
const [LATER, TIMES] = [45, 4];

/** A game by its row. */
export type Fits = (row: number) => boolean;
const all: Fits = () => true;

/** How much a game that has a word is about it, from 0 to 1. */
const much = (about: number): number => (about - HAS) / (255 - HAS);

/**
 * The games that have all of these words, by their row, the best first. Few
 * stay few: the line names the same number, and so does every list.
 * `lines` say for each of the words how much every game is about it, as in `Order.about`.
 */
export function inCommon(lines: Uint8Array[], { fame, series }: Pick<Order, "fame" | "series">, fits = all): number[] {
  const rows = [...fame.keys()].filter((row) => fits(row) && lines.every((line) => line[row]! >= HAS));
  // The weakest of the words counts as much as all of them together.
  const rated = rows.map((row) => {
    const own = lines.map((line) => much(line[row]!));
    return { row, worth: fame[row]! * KNOWN + ABOUT * 1.25 * ((own.reduce((sum, one) => sum + one, 0) / own.length + Math.min(...own)) / 2) };
  }).toSorted((a, b) => b.worth - a.worth);
  const had = new Map<number, number>();
  const placed = rated.map(({ row }, at) => {
    const before = had.get(series[row]!) ?? 0;
    had.set(series[row]!, before + 1);
    return { row, place: at + Math.min(TIMES, before) * LATER };
  });
  return placed.toSorted((a, b) => a.place - b.place).slice(0, LIST).map(({ row }) => row);
}

/** Some of all games, by their row. */
export interface Rows {
  rows: number[];
  fits: Fits;
}

/** What belongs to an earlier turn comes first, and each turn keeps its own order. No more than `most` are looked for. */
export function turnByTurn(turns: Rows[], most: number, best: (turn: Rows, most: number) => number[]): number[] {
  const found: number[] = [];
  for (const turn of turns) if (found.length < most && turn.rows.length > 0) found.push(...best(turn, most - found.length));
  return found;
}

/**
 * The best of a word among the games that a filter leaves: first those that
 * stand on its wall anyway, in their order, and then whoever has the word at
 * all. `rows` are all games that are left.
 */
export function bestAmong(best: Iterable<number>, line: Uint8Array, { rows, fits, fame, most }: Rows & { fame: Float32Array; most: number }): number[] {
  const first: number[] = [];
  for (const row of best) {
    if (row === NONE || first.length === most) break;
    if (fits(row)) first.push(row);
  }
  if (first.length === most) return first;
  const had = new Set(first);
  const worth = (row: number) => fame[row]! * KNOWN + ABOUT * 1.25 * much(line[row]!);
  const others = rows.filter((row) => line[row]! >= HAS && !had.has(row));
  return [...first, ...others.toSorted((a, b) => worth(b) - worth(a))].slice(0, most);
}
