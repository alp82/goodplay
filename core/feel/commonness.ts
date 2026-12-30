import { setImmediate } from "node:timers/promises";
import { type Fingerprints, FULL, NOTICED, STEPS, UNKNOWN } from "./fingerprints.ts";

/** A 9 says more about a game than three 3s. */
const EMPHASIS = 1.5;
/** From 0 to 1, by the value in the table. */
export const STRENGTH = Float32Array.from({ length: UNKNOWN + 1 }, (_, value) => (value === UNKNOWN ? 0 : (value / FULL) ** EMPHASIS));

/** How common each aspect is among all games, by its column. */
export interface Commonness {
  /** How many games have it. */
  games: Uint32Array;
  /** How strong it is in an average game, from 0 to 1. */
  usual: Float32Array;
  /** The same as a score from 0 to 10. */
  average: Float32Array;
}

/** Games that are worked through before others get a turn. This happens while pages are being served. */
const ROWS_AT_ONCE = 500;

export async function rowByRow(size: number, work: (row: number) => void): Promise<void> {
  for (let row = 0; row < size; row += 1) {
    if (row % ROWS_AT_ONCE === ROWS_AT_ONCE - 1) await setImmediate();
    work(row);
  }
}

export async function countAspects({ values, aspects, size }: Fingerprints): Promise<Commonness> {
  const width = aspects.length;
  const unknown = new Uint32Array(width);
  const games = new Uint32Array(width);
  const strengths = new Float64Array(width);
  const sums = new Float64Array(width);
  await rowByRow(size, (row) => {
    for (let column = 0, at = row * width; column < width; column += 1, at += 1) {
      const value = values[at]!;
      if (value === 0) continue;
      if (value === UNKNOWN) {
        unknown[column]! += 1;
        continue;
      }
      if (value >= NOTICED * STEPS) games[column]! += 1;
      strengths[column]! += STRENGTH[value]!;
      sums[column]! += value;
    }
  });
  const known = unknown.map((count) => Math.max(1, size - count));
  return {
    games,
    usual: Float32Array.from(strengths, (sum, column) => sum / known[column]!),
    average: Float32Array.from(sums, (sum, column) => sum / STEPS / known[column]!),
  };
}

/** Each fingerprint table is immutable. On the first visit only, count every
 * half step once, yielding between batches like countAspects. A column's
 * zero bucket then counts every known answer, including an explicit zero. */
const tables = new WeakMap<Fingerprints, Promise<Uint32Array[]>>();
async function frequencies({ values, size, aspects }: Fingerprints) {
  const columns = aspects.map(() => new Uint32Array(FULL + 1));
  await rowByRow(size, (row) => {
    for (let col = 0, at = row * columns.length; col < columns.length; col++, at++) {
      const value = values[at]!;
      if (value !== UNKNOWN) columns[col]![value]!++;
    }
  });
  for (const column of columns) {
    for (let i = FULL; i > 0; i--) column[i - 1]! += column[i]!;
  }
  return columns;
}

/** How many games have at least this much, out of all those with a known answer. */
export async function frequenciesOf(prints: Fingerprints) {
  const reading = tables.get(prints) ?? frequencies(prints);
  tables.set(prints, reading);
  const columns = await reading;
  return (col: number, value: number) => ({ count: columns[col]![value * STEPS]!, known: columns[col]![0]! });
}
