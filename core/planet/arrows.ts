import type { Feel } from "../feel/memory.ts";
import { around, chance } from "./chance.ts";

/** Few enough numbers for each game to compare all with all, and enough to tell them apart. */
const NUMBERS = 48;
/** So many rounds bring out the directions in which games differ most. */
const ROUNDS = 7;
const PAUSE_AFTER = 256;

/** One row for each game, all of the same length 1. How alike two are is what they have in common. */
export interface Arrows {
  count: number;
  width: number;
  values: Float32Array;
}

/**
 * What sets each game apart from the average one, in a few numbers. The
 * hundreds of traits hang together, so the directions in which games differ
 * most say nearly everything (principal components).
 */
export async function arrowsOf({ prints, likeness }: Feel, rows: number[]): Promise<Arrows> {
  const columns = prints.aspects.flatMap((_, column) => (likeness.weight(column) > 0 ? [column] : []));
  const [count, from] = [rows.length, columns.length];
  const width = Math.min(NUMBERS, from, Math.max(1, count));
  const all = new Float32Array(count * from);
  const roots = columns.map((column) => Math.sqrt(likeness.weight(column)));
  for (const [index, row] of rows.entries()) {
    if (index % PAUSE_AFTER === 0) await new Promise(setImmediate);
    for (let at = 0; at < from; at += 1) all[index * from + at] = likeness.standsOut(row, columns[at]!) / roots[at]!;
  }
  toLength1(all, from);

  const next = chance(1);
  let directions = Float64Array.from({ length: from * width }, () => around(next));
  for (let round = 0; round < ROUNDS; round += 1) {
    standApart(directions, from, width);
    const drawn = new Float64Array(from * width);
    const own = new Float64Array(width);
    for (let row = 0; row < count; row += 1) {
      if (row % PAUSE_AFTER === 0) await new Promise(setImmediate);
      own.fill(0);
      addTo(own, 0, { all, from, row, directions, width });
      for (let at = 0; at < from; at += 1) {
        const value = all[row * from + at]!;
        if (value === 0) continue;
        for (let k = 0; k < width; k += 1) drawn[at * width + k]! += value * own[k]!;
      }
    }
    directions = drawn;
  }
  standApart(directions, from, width);
  const values = new Float32Array(count * width);
  for (let row = 0; row < count; row += 1) addTo(values, row * width, { all, from, row, directions, width });
  toLength1(values, width);
  return { count, width, values };
}

interface Turned {
  all: Float32Array;
  /** How many numbers a row of `all` has, and which row is meant. */
  from: number;
  row: number;
  directions: Float64Array;
  width: number;
}

/** Adds how far a row reaches into each direction. */
function addTo(into: Float32Array | Float64Array, start: number, { all, from, row, directions, width }: Turned): void {
  for (let at = 0; at < from; at += 1) {
    const value = all[row * from + at]!;
    if (value !== 0) for (let k = 0; k < width; k += 1) into[start + k]! += value * directions[at * width + k]!;
  }
}

function toLength1(values: Float32Array, width: number): void {
  for (let from = 0; from < values.length; from += width) {
    let length = 0;
    for (let at = from; at < from + width; at += 1) length += values[at]! ** 2;
    const scale = length > 0 ? 1 / Math.sqrt(length) : 0;
    for (let at = from; at < from + width; at += 1) values[at]! *= scale;
  }
}

/** Makes the columns stand at right angles to each other, the first one staying as it is (Gram-Schmidt). */
function standApart(directions: Float64Array, height: number, width: number): void {
  for (let k = 0; k < width; k += 1) {
    for (let before = 0; before < k; before += 1) {
      let shared = 0;
      for (let at = 0; at < height; at += 1) shared += directions[at * width + k]! * directions[at * width + before]!;
      for (let at = 0; at < height; at += 1) directions[at * width + k]! -= shared * directions[at * width + before]!;
    }
    let length = 0;
    for (let at = 0; at < height; at += 1) length += directions[at * width + k]! ** 2;
    const scale = length > 1e-12 ? 1 / Math.sqrt(length) : 0;
    for (let at = 0; at < height; at += 1) directions[at * width + k]! *= scale;
  }
}

export function alike({ width, values }: Arrows, a: number, b: number): number {
  let sum = 0;
  for (let k = 0, x = a * width, y = b * width; k < width; k += 1, x += 1, y += 1) sum += values[x]! * values[y]!;
  return sum;
}
