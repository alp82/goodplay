import { setImmediate } from "node:timers/promises";
import { STRENGTH } from "../feel/commonness.ts";
import { PLENTY, UNKNOWN } from "../feel/fingerprints.ts";
import type { Feel } from "../feel/memory.ts";

export { PLENTY };

/** Rows of `withAll` that are kept. The same well-known games are what most people talk about. */
const KEPT = 400;
/** So many games are compared with all others before somebody else has a turn. */
const AT_ONCE = 40;

/**
 * Every game as an arrow from the middle of all games. Where a game has more of
 * a trait than most, the arrow goes one way, and where it has less, the other.
 * So "has fighting, like nearly every game" says nothing about a taste, and "no
 * fighting at all" says a lot. Two games point the same way (1), have nothing
 * to do with each other (0) or are opposites (-1).
 *
 * `Likeness` compares two games from an empty corner instead, which is right
 * for "what is like this one". A taste asks what sets somebody's games apart.
 * What it says about two games is all that is needed here too: moving the
 * corner to the middle only takes three numbers for each game.
 */
export class TasteSpace {
  readonly feel: Feel;
  readonly size: number;
  /** How long each game's arrow is from the empty corner, and how far it goes the way of the average game. */
  readonly #lengths: Float64Array;
  readonly #towards: Float64Array;
  /** What brings the arrow from the middle to the length 1. */
  readonly #scales: Float64Array;
  /** The average game's own arrow, multiplied by itself. */
  #average = 0;
  readonly #kept = new Map<number, Float32Array>();

  constructor(feel: Feel) {
    const { prints, common, likeness } = feel;
    const { size, values, aspects } = prints;
    this.feel = feel;
    this.size = size;
    [this.#lengths, this.#towards, this.#scales] = [new Float64Array(size), new Float64Array(size), new Float64Array(size)];
    const columns = Uint16Array.from(aspects.keys()).filter((column) => likeness.weight(column) > 0);
    const weights = Float64Array.from(columns, (column) => likeness.weight(column));
    const usual = Float64Array.from(columns, (column) => common.usual[column]!);
    for (let index = 0; index < columns.length; index += 1) this.#average += weights[index]! * usual[index]! ** 2;
    for (let row = 0; row < size; row += 1) {
      const start = row * aspects.length;
      let [length, towards] = [0, 0];
      for (let index = 0; index < columns.length; index += 1) {
        const value = values[start + columns[index]!]!;
        if (value === 0) continue;
        // What nobody could judge counts as in the average game.
        const strength = value === UNKNOWN ? usual[index]! : STRENGTH[value]!;
        length += weights[index]! * strength * strength;
        towards += weights[index]! * strength * usual[index]!;
      }
      const fromTheMiddle = length - 2 * towards + this.#average;
      this.#lengths[row] = Math.sqrt(length);
      this.#towards[row] = towards;
      this.#scales[row] = fromTheMiddle > 0 ? 1 / Math.sqrt(fromTheMiddle) : 0;
    }
  }

  /** How much each game points the way of this one, from -1 to 1, by row. */
  withAll(row: number): Float32Array {
    const all = this.#kept.get(row) ?? this.#compare([row])[0]!;
    this.#keep(row, all);
    return all;
  }

  /**
   * Compares these games with all others beforehand, so that they are at hand
   * right after. New fingerprints make all of that necessary again. Whoever is
   * no longer waited for stops after a few games.
   */
  async compareAhead(rows: number[], signal?: AbortSignal): Promise<void> {
    const wanted = rows.slice(-KEPT);
    // What is there already must not fall out while the others come in.
    for (const row of wanted) if (this.#kept.has(row)) this.withAll(row);
    const missing = wanted.filter((row) => !this.#kept.has(row));
    for (let start = 0; start < missing.length; start += AT_ONCE) {
      const some = missing.slice(start, start + AT_ONCE);
      for (const [index, all] of this.#compare(some).entries()) this.#keep(some[index]!, all);
      await setImmediate();
      signal?.throwIfAborted();
    }
  }

  /** The same as if these aspects were average in every game. */
  withAllBut(row: number, columns: number[]): Float32Array {
    const counted = columns.filter((column) => this.feel.likeness.weight(column) > 0);
    if (counted.length === 0) return this.withAll(row);
    const all = this.withAll(row).slice();
    for (const column of counted) {
      const own = this.#part(row, column);
      for (let other = 0; other < this.size; other += 1) all[other]! -= own * this.#part(other, column);
    }
    return all;
  }

  between(a: number, b: number): number {
    return this.#kept.get(a)?.[b] ?? this.#kept.get(b)?.[a] ?? this.#fromTheMiddle(this.feel.likeness.between(a, b), a, b);
  }

  /** Whatever was asked for last goes to the end, and the first one falls out. */
  #keep(row: number, all: Float32Array): void {
    this.#kept.delete(row);
    this.#kept.set(row, all);
    if (this.#kept.size > KEPT) this.#kept.delete(this.#kept.keys().next().value!);
  }

  #compare(rows: number[]): Float32Array[] {
    return this.feel.likeness.withEach(rows).map((all, index) => all.map((likeness, other) => this.#fromTheMiddle(likeness, rows[index]!, other)));
  }

  /** What a likeness from the empty corner is when one looks from the middle of all games. */
  #fromTheMiddle(likeness: number, a: number, b: number): number {
    return this.#scales[a]! * this.#scales[b]! * (likeness * this.#lengths[a]! * this.#lengths[b]! - this.#towards[a]! - this.#towards[b]! + this.#average);
  }

  /** How far a game's arrow goes in the direction of one aspect. */
  #part(row: number, column: number): number {
    const { prints, likeness } = this.feel;
    return this.#scales[row]! * (likeness.standsOut(row, column) / Math.sqrt(likeness.weight(column)));
  }
}

/** New fingerprints make a new `Feel`, and the old arrows go with the old one. */
const spaces = new WeakMap<Feel, TasteSpace>();

export function spaceOf(feel: Feel): TasteSpace {
  let space = spaces.get(feel);
  if (!space) spaces.set(feel, (space = new TasteSpace(feel)));
  return space;
}
