import type { Fingerprints } from "./fingerprints.ts";

/** Enough games to see whether two aspects go together. */
const LOOKED_AT = 1500;

/** From -1 to 1. 0 when one of them is the same everywhere. */
export function correlation(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let [sumA, sumB] = [0, 0];
  for (let index = 0; index < a.length; index += 1) {
    sumA += a[index]!;
    sumB += b[index]!;
  }
  const [meanA, meanB] = [sumA / a.length, sumB / b.length];
  let [both, onlyA, onlyB] = [0, 0, 0];
  for (let index = 0; index < a.length; index += 1) {
    const [x, y] = [a[index]! - meanA, b[index]! - meanB];
    both += x * y;
    onlyA += x * x;
    onlyB += y * y;
  }
  return onlyA > 0 && onlyB > 0 ? both / Math.sqrt(onlyA * onlyB) : 0;
}

/** Remembers what it worked out, because the same aspects come up again and again. */
const known = new WeakMap<Fingerprints, { columns: Map<number, Float32Array>; pairs: Map<number, number> }>();

/** How much two aspects say the same, from 0 to 1. Matches and playing against people nearly do. */
export function sameness(prints: Fingerprints, a: number, b: number): number {
  if (a === b) return 1;
  let own = known.get(prints);
  if (!own) known.set(prints, (own = { columns: new Map(), pairs: new Map() }));
  const { columns, pairs } = own;
  const pair = Math.min(a, b) * prints.aspects.length + Math.max(a, b);
  let same = pairs.get(pair);
  if (same === undefined) {
    const step = Math.max(1, Math.floor(prints.size / LOOKED_AT));
    const read = (column: number) => {
      let values = columns.get(column);
      if (!values) columns.set(column, (values = Float32Array.from({ length: Math.ceil(prints.size / step) }, (_, index) => prints.value(index * step, column) ?? 0)));
      return values;
    };
    pairs.set(pair, (same = Math.max(0, correlation(read(a), read(b)))));
  }
  return same;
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
