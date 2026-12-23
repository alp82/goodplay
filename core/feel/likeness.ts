import { FULL, type Fingerprints, UNKNOWN } from "./fingerprints.ts";

/** A 9 says more about a game than three 3s. */
const EMPHASIS = 1.5;

/** Tells how alike two games are, by the scores in the vector. A trait that almost every game has counts less than a rare one. */
export class Likeness {
  readonly #prints: Fingerprints;
  /** The columns that count, and how much each does. */
  readonly #columns: number[];
  readonly weights: Float64Array;

  constructor(prints: Fingerprints) {
    this.#prints = prints;
    this.#columns = prints.aspects.flatMap(({ address }, column) => (prints.list.traits.get(address)?.part === "vector" ? [column] : []));
    this.weights = new Float64Array(prints.aspects.length);
    for (const column of this.#columns) {
      let sum = 0;
      for (let row = 0; row < prints.size; row += 1) sum += strength(prints.values[row * prints.aspects.length + column]!);
      this.weights[column] = Math.log(1 + prints.size / (1 + sum));
    }
  }

  /** From 0 to 1. Traits that nobody could judge in one of the two are left out for both. */
  between(a: number, b: number): number {
    const { values, aspects } = this.#prints;
    let shared = 0;
    let ownA = 0;
    let ownB = 0;
    for (const column of this.#columns) {
      const [x, y] = [values[a * aspects.length + column]!, values[b * aspects.length + column]!];
      if (x === UNKNOWN || y === UNKNOWN) continue;
      const weight = this.weights[column]!;
      shared += weight * strength(x) * strength(y);
      ownA += weight * strength(x) ** 2;
      ownB += weight * strength(y) ** 2;
    }
    return ownA > 0 && ownB > 0 ? shared / Math.sqrt(ownA * ownB) : 0;
  }

  /** What two games share, from what counts most to what counts least. */
  shared(a: number, b: number): { column: number; weight: number }[] {
    const { values, aspects } = this.#prints;
    return this.#columns
      .map((column) => {
        const [x, y] = [values[a * aspects.length + column]!, values[b * aspects.length + column]!];
        return { column, weight: x === UNKNOWN || y === UNKNOWN ? 0 : this.weights[column]! * strength(x) * strength(y) };
      })
      .filter(({ weight }) => weight > 0)
      .toSorted((one, other) => other.weight - one.weight);
  }
}

const POWERS = Float64Array.from({ length: 256 }, (_, value) => (value === UNKNOWN ? 0 : (value / FULL) ** EMPHASIS));
const strength = (value: number): number => POWERS[value]!;
