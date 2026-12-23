import { setImmediate } from "node:timers/promises";
import { STRENGTH } from "../feel/commonness.ts";
import { PLENTY, UNKNOWN } from "../feel/fingerprints.ts";
import type { Feel } from "../feel/memory.ts";

export { PLENTY };

/** Rows of `withAll` that are kept. The same well-known games are what most people talk about. */
const KEPT = 400;

/**
 * Every game as an arrow from the middle of all games. Where a game has more of
 * a trait than most, the arrow goes one way, and where it has less, the other.
 * So "has fighting, like nearly every game" says nothing about a taste, and "no
 * fighting at all" says a lot. Two games point the same way (1), have nothing
 * to do with each other (0) or are opposites (-1).
 *
 * `Likeness` compares two games from an empty corner instead, which is right
 * for "what is like this one". A taste asks what sets somebody's games apart.
 */
export class TasteSpace {
  readonly feel: Feel;
  /** The aspects that count, by their column in the fingerprints. */
  readonly columns: number[];
  readonly size: number;
  /** A row for each game, of the length 1. */
  readonly #arrows: Float32Array;
  readonly #kept = new Map<number, Float32Array>();

  constructor(feel: Feel) {
    const { prints, common, likeness } = feel;
    this.feel = feel;
    this.size = prints.size;
    this.columns = prints.aspects.flatMap((_, column) => (likeness.weight(column) > 0 ? [column] : []));
    const width = this.columns.length;
    const roots = this.columns.map((column) => Math.sqrt(likeness.weight(column)));
    const usual = this.columns.map((column) => common.usual[column]!);
    this.#arrows = new Float32Array(this.size * width);
    for (let row = 0; row < this.size; row += 1) {
      const [from, to] = [row * prints.aspects.length, row * width];
      let length = 0;
      for (let index = 0; index < width; index += 1) {
        const value = prints.values[from + this.columns[index]!]!;
        // What nobody could judge counts as in the average game.
        const part = value === UNKNOWN ? 0 : roots[index]! * (STRENGTH[value]! - usual[index]!);
        this.#arrows[to + index] = part;
        length += part * part;
      }
      const scale = length > 0 ? 1 / Math.sqrt(length) : 0;
      for (let index = 0; index < width; index += 1) this.#arrows[to + index]! *= scale;
    }
  }

  /** How much each game points the way of this one, from -1 to 1, by row. */
  withAll(row: number): Float32Array {
    let all = this.#kept.get(row);
    if (all) this.#kept.delete(row);
    else all = this.#compare(row);
    // Whatever was asked for last goes to the end, and the first one falls out.
    this.#kept.set(row, all);
    if (this.#kept.size > KEPT) this.#kept.delete(this.#kept.keys().next().value!);
    return all;
  }

  /**
   * Compares these games with all others beforehand, so that they are at hand
   * right after. New fingerprints make all of that necessary again. For
   * somebody with many games it takes a while, and the server goes on with other
   * answers after each game. A single answer needs several such turns.
   */
  async compareAhead(rows: number[]): Promise<void> {
    for (const row of rows.slice(-KEPT)) {
      const isNew = !this.#kept.has(row);
      this.withAll(row);
      if (isNew) await setImmediate();
    }
  }

  /** The same as if these aspects were average in every game. */
  withAllBut(row: number, columns: number[]): Float32Array {
    const width = this.columns.length;
    const indexes = columns.flatMap((column) => (this.columns.includes(column) ? [this.columns.indexOf(column)] : []));
    if (indexes.length === 0) return this.withAll(row);
    const all = this.withAll(row).slice();
    for (const index of indexes) {
      const own = this.#arrows[row * width + index]!;
      for (let other = 0; other < this.size; other += 1) all[other]! -= own * this.#arrows[other * width + index]!;
    }
    return all;
  }

  between(a: number, b: number): number {
    return this.#kept.get(a)?.[b] ?? this.#kept.get(b)?.[a] ?? this.#multiply(a, b);
  }

  /** Four games at a time, which takes half as long as one after the other. */
  #compare(row: number): Float32Array {
    const { size } = this;
    const width = this.columns.length;
    const arrows = this.#arrows;
    const own = arrows.slice(row * width, (row + 1) * width);
    const all = new Float32Array(size);
    const inFours = size - (size % 4);
    for (let other = 0; other < inFours; other += 4) {
      const first = other * width;
      const second = first + width;
      const third = second + width;
      const fourth = third + width;
      let a = 0;
      let b = 0;
      let c = 0;
      let d = 0;
      for (let index = 0; index < width; index += 1) {
        const part = own[index]!;
        a += part * arrows[first + index]!;
        b += part * arrows[second + index]!;
        c += part * arrows[third + index]!;
        d += part * arrows[fourth + index]!;
      }
      all[other] = a;
      all[other + 1] = b;
      all[other + 2] = c;
      all[other + 3] = d;
    }
    for (let other = inFours; other < size; other += 1) all[other] = this.#multiply(row, other);
    return all;
  }

  #multiply(a: number, b: number): number {
    const width = this.columns.length;
    const arrows = this.#arrows;
    let sum = 0;
    for (let index = 0, x = a * width, y = b * width; index < width; index += 1, x += 1, y += 1) sum += arrows[x]! * arrows[y]!;
    return sum;
  }
}

/** New fingerprints make a new `Feel`, and the old arrows go with the old one. */
const spaces = new WeakMap<Feel, TasteSpace>();

export function spaceOf(feel: Feel): TasteSpace {
  let space = spaces.get(feel);
  if (!space) spaces.set(feel, (space = new TasteSpace(feel)));
  return space;
}
