import { HAS } from "./strength.ts";

/** Which of all games, one bit for each row. */
export type Some = Uint32Array;

const BITS = 32;

/** How many bits of a number are set. */
function ones(bits: number): number {
  let n = bits - ((bits >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/**
 * Which games have which words, one bit for each of both. That is four
 * megabytes for 1,537 words and 20,000 games, and small enough to count for
 * every word at once how many games it would leave.
 */
export class Having {
  /** The games by their row. */
  readonly ids: Uint32Array;
  readonly #row: Map<number, number>;
  readonly #wide: number;
  readonly #bits: Uint32Array;

  constructor(ids: Uint32Array, words: number) {
    this.ids = ids;
    this.#row = new Map([...ids].map((id, row) => [id, row]));
    this.#wide = Math.ceil(ids.length / BITS);
    this.#bits = new Uint32Array(words * this.#wide);
  }

  /** Takes over the line of a word from the table that says how much each game is about it. */
  learn(word: number, about: Uint8Array): void {
    const from = word * this.#wide;
    for (let row = 0; row < about.length; row += 1) if (about[row]! >= HAS) this.#bits[from + (row >>> 5)]! |= 1 << (row & 31);
  }

  /** The games that have all of these words, and all games where there are none. */
  all(words: number[]): Some {
    const some = new Uint32Array(this.#wide).fill(0xffffffff);
    if (this.ids.length % BITS > 0) some[this.#wide - 1] = (1 << this.ids.length % BITS) - 1;
    for (const word of words) for (let k = 0; k < this.#wide; k += 1) some[k]! &= this.#bits[word * this.#wide + k]!;
    return some;
  }
  /** Those of them that are among these games. */
  among(some: Some, ids: Iterable<number>): Some {
    const own = new Uint32Array(this.#wide);
    for (const id of ids) {
      const row = this.#row.get(id);
      if (row !== undefined) own[row >>> 5]! |= 1 << (row & 31);
    }
    return own.map((bits, k) => bits & some[k]!);
  }

  idsOf(some: Some): number[] {
    const ids: number[] = [];
    for (const [k, whole] of some.entries()) for (let bits = whole; bits !== 0; bits &= bits - 1) ids.push(this.ids[k * BITS + 31 - Math.clz32(bits & -bits)]!);
    return ids;
  }

  /** How many of these games each word would leave. */
  counts(some: Some): number[] {
    // Where few games are left, most of the bits say nothing.
    const parts = [...some.keys()].filter((k) => some[k] !== 0);
    return Array.from({ length: this.#bits.length / (this.#wide || 1) }, (_, word) => {
      const from = word * this.#wide;
      let count = 0;
      for (const k of parts) count += ones(this.#bits[from + k]! & some[k]!);
      return count;
    });
  }
}
