import { ABOUT, HAS, KNOWN, LIST, type Order, SOME } from "./strength.ts";

/** With fewer games than this that have all the words, those come along that have a little of one. */
const ENOUGH = 30;
/** So many places a further game of a series comes behind its own, and at most so many times. */
const [LATER, TIMES] = [45, 4];

/** How much a game is about a word, from 0 to 1. */
const much = (about: number): number => (about >= HAS ? (about - HAS) / (255 - HAS) : (about / HAS) * 0.25);

/**
 * The games that several words have in common, by their row, the best first.
 * `lines` say for each of the words how much every game is about it, as in `Order.about`.
 */
export function inCommon(lines: Uint8Array[], { fame, series }: Pick<Order, "fame" | "series">): number[] {
  const having = (least: number) => [...fame.keys()].filter((row) => lines.every((line) => line[row]! >= least));
  const strict = having(HAS);
  const rows = strict.length < ENOUGH ? having(SOME) : strict;
  // The weakest of the words counts as much as all of them together.
  const rated = rows.map((row) => {
    const own = lines.map((line) => much(line[row]!));
    const isAll = lines.every((line) => line[row]! >= HAS);
    return { row, worth: fame[row]! * KNOWN + ABOUT * 1.25 * ((own.reduce((sum, one) => sum + one, 0) / own.length + Math.min(...own)) / 2) + (isAll ? 1 : 0) };
  }).toSorted((a, b) => b.worth - a.worth);
  const had = new Map<number, number>();
  const placed = rated.map(({ row }, at) => {
    const before = had.get(series[row]!) ?? 0;
    had.set(series[row]!, before + 1);
    return { row, place: at + Math.min(TIMES, before) * LATER };
  });
  return placed.toSorted((a, b) => a.place - b.place).slice(0, LIST).map(({ row }) => row);
}
