import type { TraitValue } from "../fingerprint/answer.ts";
import { HIGHEST_SCORE, type TraitList } from "../fingerprint/definition.ts";
import { type Aspect, aspectsOf } from "./aspects.ts";
import { BLEND_GROUP, BLENDS, partsOf } from "./blends.ts";

export interface Fingerprint {
  gameId: number;
  traits: Record<string, TraitValue>;
  unknown: string[];
}

/** In the tables below. An unknown value is never taken for 0. */
export const UNKNOWN = 255;
/** Two answers can meet halfway, so the tables count in halves. */
export const STEPS = 2;
/** What a flag or a choice that is there counts in the tables, the same as the highest score. */
export const FULL = HIGHEST_SCORE * STEPS;
/** From this score on a game has an aspect: one notices it now and then. */
export const NOTICED = 3;
/** From here on it has a good deal of it. */
export const PLENTY = 6;

/**
 * All fingerprints of one list as one table of small numbers: a row per game,
 * a column per aspect. It doesn't change. New fingerprints make a new table,
 * so a search that is under way keeps the one it began with.
 */
export class Fingerprints {
  readonly list: TraitList;
  readonly aspects: Aspect[];
  readonly column: Map<string, number>;
  readonly gameIds: number[];
  readonly row: Map<number, number>;
  /** From 0 to `FULL`, or `UNKNOWN`. */
  readonly values: Uint8Array;
  readonly #blends: { column: number; parts: { column: number; factor: number }[] }[];

  constructor(list: TraitList, fingerprints: Fingerprint[] = [], before?: Fingerprints) {
    this.list = list;
    this.aspects = before?.aspects ?? [...aspectsOf(list).values()];
    this.column = before?.column ?? new Map(this.aspects.map(({ address }, index) => [address, index]));
    this.#blends = before ? before.#blends : BLENDS.flatMap((blend) => {
      const column = this.column.get(`${BLEND_GROUP.key}.${blend.key}`);
      const parts = partsOf(blend).flatMap(({ address, factor }) => {
        const part = this.column.get(address);
        return part === undefined ? [] : [{ column: part, factor }];
      });
      return column === undefined ? [] : [{ column, parts }];
    });
    this.row = new Map(before?.row);
    for (const { gameId } of fingerprints) if (!this.row.has(gameId)) this.row.set(gameId, this.row.size);
    this.gameIds = [...this.row.keys()];
    this.values = new Uint8Array(this.gameIds.length * this.aspects.length);
    if (before) this.values.set(before.values);
    for (const fingerprint of fingerprints) this.#fill(fingerprint);
  }

  get size(): number {
    return this.gameIds.length;
  }

  /**
   * The same with these games added, or with other values for them. The
   * fingerprints come in parts, because all of them at once take a lot of
   * memory, and go into one new table that has room for all of them.
   */
  async with(gameIds: number[], parts: Iterable<Fingerprint[]> | AsyncIterable<Fingerprint[]>): Promise<Fingerprints> {
    const next = new Fingerprints(this.list, gameIds.map((gameId) => ({ gameId, traits: {}, unknown: [] })), this);
    for await (const part of parts) for (const fingerprint of part) next.#fill(fingerprint);
    return next;
  }

  /** From 0 to 10, or null when nobody could judge it. A flag or choice that is there is a 10. */
  value(row: number, column: number): number | null {
    const value = this.values[row * this.aspects.length + column]!;
    return value === UNKNOWN ? null : value / STEPS;
  }

  #fill({ gameId, traits, unknown }: Fingerprint): void {
    const start = this.row.get(gameId)! * this.aspects.length;
    this.values.fill(0, start, start + this.aspects.length);
    const set = (address: string, value: number) => {
      const column = this.column.get(address);
      if (column !== undefined) this.values[start + column] = value;
    };
    for (const address of unknown) {
      set(address, UNKNOWN);
      for (const { key } of this.list.traits.get(address)?.choices ?? []) set(`${address}.${key}`, UNKNOWN);
    }
    // Choices can also stand in unknown. Those that were chosen are certain.
    for (const [address, value] of Object.entries(traits)) {
      if (Array.isArray(value)) for (const key of value) set(`${address}.${key}`, FULL);
      else set(address, value === true ? FULL : value * STEPS);
    }
    for (const { column, parts } of this.#blends) {
      let most = 0;
      let unsure = false;
      for (const part of parts) {
        const value = this.values[start + part.column]!;
        if (value === UNKNOWN) unsure = true;
        else most = Math.max(most, Math.round(value * part.factor));
      }
      this.values[start + column] = unsure && most < NOTICED * STEPS ? UNKNOWN : most;
    }
  }
}
