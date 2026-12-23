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
const STEPS = 2;
/** What a flag or a choice that is there counts in the tables, the same as the highest score. */
export const FULL = HIGHEST_SCORE * STEPS;
/** From this score on a game has an aspect: one notices it now and then. */
export const NOTICED = 3;

/** All fingerprints of one list as one table of small numbers: a row per game, a column per aspect. */
export class Fingerprints {
  readonly list: TraitList;
  readonly aspects: Aspect[];
  readonly column = new Map<string, number>();
  readonly gameIds: number[];
  readonly row = new Map<number, number>();
  /** From 0 to `FULL`, or `UNKNOWN`. */
  readonly values: Uint8Array;
  readonly #blends: { column: number; parts: { column: number; factor: number }[] }[];

  constructor(list: TraitList, fingerprints: Fingerprint[]) {
    this.list = list;
    this.aspects = [...aspectsOf(list).values()];
    this.aspects.forEach(({ address }, index) => this.column.set(address, index));
    this.gameIds = fingerprints.map(({ gameId }) => gameId);
    this.gameIds.forEach((id, index) => this.row.set(id, index));
    this.#blends = BLENDS.flatMap((blend) => {
      const column = this.column.get(`${BLEND_GROUP.key}.${blend.key}`);
      const parts = partsOf(blend).flatMap(({ address, factor }) => {
        const part = this.column.get(address);
        return part === undefined ? [] : [{ column: part, factor }];
      });
      return column === undefined ? [] : [{ column, parts }];
    });
    this.values = new Uint8Array(fingerprints.length * this.aspects.length);
    fingerprints.forEach((fingerprint, row) => this.#fill(row, fingerprint));
  }

  get size(): number {
    return this.gameIds.length;
  }

  /** From 0 to 10, or null when nobody could judge it. A flag or choice that is there is a 10. */
  value(row: number, column: number): number | null {
    const value = this.values[row * this.aspects.length + column]!;
    return value === UNKNOWN ? null : value / STEPS;
  }

  #fill(row: number, { traits, unknown }: Fingerprint): void {
    const start = row * this.aspects.length;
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
