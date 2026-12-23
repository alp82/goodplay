import type { Fingerprints } from "./fingerprints.ts";

/** Enough games to see whether two aspects go together. */
const LOOKED_AT = 1000;
/** After so much growth, what goes together is worked out again. */
const GROWTH = 1.1;

interface Known {
  size: number;
  columns: Map<number, Float32Array>;
  pairs: Map<number, number>;
}

/**
 * Remembers what it worked out, because the same aspects come up again and
 * again. New fingerprints come in all the time, and a few of them don't change
 * which aspects go together.
 */
const known = new WeakMap<Fingerprints["list"], Known>();

/** How much two aspects say the same, from 0 to 1. Matches and playing against people nearly do. */
export function sameness(prints: Fingerprints, a: number, b: number): number {
  if (a === b) return 1;
  let own = known.get(prints.list);
  if (!own || prints.size < own.size || prints.size > own.size * GROWTH) known.set(prints.list, (own = { size: prints.size, columns: new Map(), pairs: new Map() }));
  const pair = Math.min(a, b) * prints.aspects.length + Math.max(a, b);
  let same = own.pairs.get(pair);
  if (same === undefined) {
    const [x, y] = [spreadOf(prints, own, a), spreadOf(prints, own, b)];
    let sum = 0;
    for (let index = 0; index < x.length; index += 1) sum += x[index]! * y[index]!;
    own.pairs.set(pair, (same = Math.max(0, sum)));
  }
  return same;
}

/** How far each game is above or below the average in one aspect, so that two of these multiplied give their correlation. */
function spreadOf(prints: Fingerprints, { size, columns }: Known, column: number): Float32Array {
  let spread = columns.get(column);
  if (spread) return spread;
  const step = Math.max(1, Math.floor(size / LOOKED_AT));
  spread = Float32Array.from({ length: Math.ceil(size / step) }, (_, index) => prints.value(index * step, column) ?? 0);
  const mean = spread.reduce((sum, value) => sum + value, 0) / spread.length;
  const length = Math.sqrt(spread.reduce((sum, value) => sum + (value - mean) ** 2, 0));
  // An aspect that is the same everywhere goes with nothing.
  for (let index = 0; index < spread.length; index += 1) spread[index] = length > 0 ? (spread[index]! - mean) / length : 0;
  columns.set(column, spread);
  return spread;
}

/**
 * Picks the few that say the most, one after the other. What nearly repeats
 * something that was already picked counts for less, and a group gives no more
 * than its share.
 */
export function pickTelling<T extends { column: number; weight: number }>(prints: Fingerprints, candidates: T[], options: { count: number; perGroup: number; said?: number[] }): T[] {
  const { count, perGroup, said = [] } = options;
  const left = candidates.map((candidate) => ({ candidate, weight: said.reduce((weight, column) => weight * (1 - sameness(prints, column, candidate.column)), candidate.weight) }));
  const picked: T[] = [];
  const groups = new Map<string, number>();
  while (picked.length < count) {
    const best = left.reduce<(typeof left)[number] | null>((one, other) => (other.weight > (one?.weight ?? 0) ? other : one), null);
    if (!best) break;
    const { candidate } = best;
    const group = prints.aspects[candidate.column]!.group.key;
    picked.push(candidate);
    groups.set(group, (groups.get(group) ?? 0) + 1);
    for (const other of left) {
      const isFull = groups.get(prints.aspects[other.candidate.column]!.group.key) === perGroup;
      other.weight *= other === best || isFull ? 0 : 1 - sameness(prints, candidate.column, other.candidate.column);
    }
  }
  return picked;
}
