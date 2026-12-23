import { HIGHEST_SCORE } from "../fingerprint/definition.ts";
import type { Feel } from "./memory.ts";
import type { Degree } from "./query.ts";

/** One thing that was asked for. */
export interface Wish {
  column: number;
  turn: "more" | "less";
  /** Null for what is there or not, such as a ship. */
  degree: Degree | null;
  weight: number;
  /** How much of it the start games have, or null without any. */
  before: number | null;
}

/** What a wish weighs beside the others. "A lot of tension" matters more to somebody than "a bit of humor". */
const WEIGHT = { little: 0.7, usual: 1, lots: 1.6 };

/** From here on a wish is granted. */
export const GRANTED = 0.6;

/** Points of a curve: at so many points of a score, a wish is granted so far. Between two of them it is a straight line. */
type Curve = readonly (readonly [at: number, granted: number])[];

const enough = (score: number) => (score < 7 ? 0.85 * (score / 7) ** 1.5 : 0.85 + 0.05 * (score - 7));

/** How far a score alone grants a wish. */
const ITSELF: Record<Wish["turn"], Record<Degree | "usual", (score: number) => number>> = {
  more: {
    // It is there and not the main thing.
    little: along([[0, 0], [1, 0.4], [3, 1], [5, 1], [7, 0.7], [10, 0.3]]),
    // From 7 on it is one of the main things. The rest is for even more.
    usual: enough,
    // It is what the game is about.
    lots: along([[0, 0], [5, 0.15], [7, 0.5], [8, 0.75], [9, 0.95], [10, 1]]),
  },
  less: {
    little: along([[0, 0.9], [2, 1], [4, 1], [6, 0.6], [8, 0.2], [10, 0]]),
    usual: (score) => (1 - score / HIGHEST_SCORE) ** 1.5,
    lots: along([[0, 1], [1, 0.9], [2, 0.6], [3, 0.3], [5, 0]]),
  },
};

/** How far a change from the start games grants a wish, by its size in the wanted direction. */
const CHANGE: Record<Degree | "usual", { curve: (change: number) => number; full: number }> = {
  // Two points are a bit. Far more than that is another wish.
  little: { full: 2, curve: along([[-3, 0], [0, 0.3], [1, 0.8], [2, 1], [3, 1], [5, 0.6], [8, 0.3]]) },
  // One notices three points.
  usual: { full: 3, curve: along([[-10, 0], [0, 0.35], [3, 1]]) },
  lots: { full: 5, curve: along([[-5, 0], [0, 0.15], [3, 0.6], [5, 1]]) },
};

export const weightAt = (degree: Degree | null): number => WEIGHT[degree ?? "usual"];

/** How far a score grants a wish, from 0 to 1. With start games it is also about the change from there. */
export function granted({ turn, degree, before }: Wish, score: number): number {
  const kind = degree ?? "usual";
  const itself = ITSELF[turn][kind](score);
  // "Hardly any" is the same from everywhere.
  if (before === null || (turn === "less" && degree === "lots")) return itself;
  const { curve, full } = CHANGE[kind];
  const change = turn === "more" ? score - before : before - score;
  // Where there is less room than a full change, reaching the end is one.
  const room = turn === "more" ? HIGHEST_SCORE - before : before;
  const changed = curve(change > 0 && room < full ? (change / room) * full : room === 0 && change === 0 ? full : change);
  // "A bit more" says nothing about how much there is in the end.
  return degree === "little" ? changed : (itself + changed) / 2;
}

/** How far each game grants a wish. What nobody could judge counts as in the average game. */
export function grantsOf({ prints, common }: Feel, wish: Wish): (row: number) => number {
  // A score has few different values, so each is worked out once.
  const known = new Map<number, number>();
  return (row) => {
    const score = prints.value(row, wish.column) ?? common.average[wish.column]!;
    let grant = known.get(score);
    if (grant === undefined) known.set(score, (grant = granted(wish, score)));
    return grant;
  };
}

function along(curve: Curve): (at: number) => number {
  return (at) => {
    const next = curve.findIndex(([end]) => end >= at);
    if (next === 0) return curve[0]![1];
    if (next < 0) return curve.at(-1)![1];
    const [[start, from], [end, to]] = [curve[next - 1]!, curve[next]!];
    return from + ((to - from) * (at - start)) / (end - start);
  };
}
