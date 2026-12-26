import type { Places } from "./places.ts";
import { clamp, smooth } from "./play.ts";

/** Milliseconds that a name stays without its column, so that it doesn't blink on the way to the next one, and in which it comes and goes. */
const [WAITS, COMES, GOES] = [110, 110, 170];

/** The name of a group in the middle of the whole planet. It belongs to the column that is lit, and goes with it. */
export class MiddleName {
  /** The group, or -1. While its name goes it is still the last one. */
  land = -1;
  /** How much of the name is there, from 0 to 1. */
  seen = 0;
  #part = 0;
  #dark = 0;
  /** Once in every picture, with the group whose column is lit, or -1. */
  tick(lit: number, since: number): void {
    if (lit >= 0) this.land = lit;
    this.#dark = lit >= 0 ? 0 : this.#dark + since;
    const isOn = lit >= 0 || (this.#dark < WAITS && this.#part > 0);
    this.#part = clamp(this.#part + (isOn ? since / COMES : -since / GOES), 0, 1);
    this.seen = smooth(0, 1, this.#part);
  }
  /** On the way nearer it goes above its columns, and there every group has its name. `part` is how far on that way it is. */
  on(part: number): number {
    return this.seen + (1 - this.seen) * part;
  }
  /** Other words have games now, so its group has another number. */
  follows(places: Pick<Places, "blocks" | "landAt">, change: () => (k: number) => number): (k: number) => number {
    const first = places.blocks[this.land]?.land.from;
    const goes = change();
    if (first !== undefined) this.land = places.landAt[goes(first)]!;
    return goes;
  }
}
