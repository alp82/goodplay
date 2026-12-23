import type { TasteSpace } from "./space.ts";
import type { Shelf } from "./taste.ts";
import type { Leaning, Verdict } from "./verdicts.ts";

/** What a verdict is worth, from "more of this" at 1 to "none of this" below 0. Nothing said is 0. */
const WORTH: Record<Verdict, number> = { loved: 1, want: 0.5, fine: 0.4, no: -0.8 };
/**
 * How unsure a verdict is. A game can be not for somebody for one small reason,
 * and that says less about the games around it than loving it does. Somebody
 * who wants to play a game only knows it from the outside.
 */
export const NOT_SURE: Record<Verdict, number> = { loved: 0.4, no: 0.8, fine: 0.7, want: 1.2 };
/**
 * How far a verdict reaches: the smaller, the more it is about games that are
 * very much alike. With this, somebody who loves cozy farms and horror gets
 * both, and not what lies between them.
 */
const REACH = 0.4;
/**
 * Two games of the same time say more about each other, because somebody who
 * loves the adventures of 1993 may not care for those of today. Half of what
 * they say goes away with the years, most of it once `SOME_YEARS` have passed.
 */
const [FADES, SOME_YEARS] = [0.5, 8];
const STAYS = Float64Array.from({ length: 100 }, (_, years) => 1 - FADES + FADES * Math.exp(-((years / SOME_YEARS) ** 2) / 2));
/** A trait that was corrected moves a game that is all about it by this much. */
const LEANS: Record<Leaning, number> = { for: 0.3, either: 0, against: -0.6 };
/** More verdicts than these only make the same answer slower. The newest count. */
export const MOST_LOOKED_AT = 200;

export interface Known {
  row: number;
  verdict: Verdict;
}

/** How well each game fits somebody, by what they said. */
export interface Fit {
  /** By row. Up to about 1 for games just like the loved ones, and below 0 for what this isn't for. */
  value: Float32Array;
  /** From 1, where nothing is known about such games, down to almost 0. */
  doubt(row: number): number;
  /** What each verdict did to this game, the strongest first. Together with the corrected traits they make its value. */
  pulls(row: number): (Known & { by: number })[];
}

/** How much one game says about another, from 0 to 1, by how alike they are and how many years lie between them. */
export const closeness = (alike: number, years: number) => Math.exp((alike - 1) / REACH) * (STAYS[Math.abs(years)] ?? 1 - FADES);

/**
 * Learns from what somebody said how every other game fits. Each verdict pulls
 * the games around it up or down, and several about the same thing count
 * together only once (this is a Gaussian process, a common way of guessing a
 * whole landscape from a few points). It also knows where it knows nothing.
 */
export function learn(space: TasteSpace, { years }: Pick<Shelf, "years">, said: Known[], leanings: ReadonlyMap<number, Leaning>): Fit {
  const known = said.slice(-MOST_LOOKED_AT);
  const value = new Float32Array(space.size);
  // What somebody corrected no longer makes two games alike or different. It counts for itself.
  const corrected = [...leanings.keys()];
  const near = known.map(({ row }) => space.withAllBut(row, corrected).map((alike, other) => closeness(alike, years[other]! - years[row]!)));
  const root = rootOf(known.map(({ verdict }, a) => known.map(({ row }, b) => near[a]![row]! + (a === b ? NOT_SURE[verdict] : 0))));
  const pull = solve(root, known.map(({ verdict }) => WORTH[verdict]));
  for (const [index, all] of near.entries()) for (let row = 0; row < value.length; row += 1) value[row]! += pull[index]! * all[row]!;
  const { prints } = space.feel;
  for (const [column, leaning] of leanings) {
    if (LEANS[leaning] === 0) continue;
    for (let row = 0; row < value.length; row += 1) value[row]! += LEANS[leaning] * plainly(prints.value(row, column) ?? 0);
  }
  return {
    value,
    doubt: (row) => 1 - Math.min(1, halfSolve(root, near.map((all) => all[row]!)).reduce((sum, part) => sum + part * part, 0)),
    pulls: (row) => known.map((one, index) => ({ ...one, by: pull[index]! * near[index]![row]! })).toSorted((a, b) => Math.abs(b.by) - Math.abs(a.by)),
  };
}

/** From 0 for a trait that one hardly notices to 1 for what a game is about. */
const plainly = (score: number) => Math.min(1, Math.max(0, (score - 3) / 5));

/** The Cholesky root of a symmetric matrix, as rows. */
function rootOf(matrix: ArrayLike<number>[]): Float64Array[] {
  const root = matrix.map((_, index) => new Float64Array(index + 1));
  for (let a = 0; a < matrix.length; a += 1) {
    for (let b = 0; b <= a; b += 1) {
      let sum = matrix[a]![b]!;
      for (let k = 0; k < b; k += 1) sum -= root[a]![k]! * root[b]![k]!;
      root[a]![b] = a === b ? Math.sqrt(Math.max(sum, 1e-9)) : sum / root[b]![b]!;
    }
  }
  return root;
}

function halfSolve(root: Float64Array[], right: ArrayLike<number>): Float64Array {
  const half = new Float64Array(root.length);
  for (let a = 0; a < root.length; a += 1) {
    let sum = right[a]!;
    for (let b = 0; b < a; b += 1) sum -= root[a]![b]! * half[b]!;
    half[a] = sum / root[a]![a]!;
  }
  return half;
}

function solve(root: Float64Array[], right: number[]): Float64Array {
  const half = halfSolve(root, right);
  const solved = new Float64Array(root.length);
  for (let a = root.length - 1; a >= 0; a -= 1) {
    let sum = half[a]!;
    for (let b = a + 1; b < root.length; b += 1) sum -= root[b]![a]! * solved[b]!;
    solved[a] = sum / root[a]![a]!;
  }
  return solved;
}
