import { COLUMNS, WHEELS } from "./groups.ts";
import { WIDE_COLUMNS } from "./look.ts";
import { MiddleName } from "./middle-name.ts";
import { Places } from "./places.ts";
import { clamp } from "./play.ts";

/** Where everything is between two resting places: `u` goes from the whole planet to the columns, and `v` from there to the wheels. */
export class OnWay extends Places {
  /** The group whose name goes from the middle of the planet to its columns, and how much of that is there before. */
  hub = -1;
  readonly named = new MiddleName();
  /** The place that one looks at. Whatever is further away from it comes later. */
  eye = 0;
  get u(): number {
    return clamp(this.look.z / COLUMNS, 0, 1);
  }
  get v(): number {
    return clamp((this.look.z - COLUMNS) / (WHEELS - COLUMNS), 0, 1);
  }
  /** How far a place is from the one that one looks at, from 0 to 1: as columns see it, and as words on the wheels do. */
  offU(unit: number, eye: number): number {
    return Math.min(1, Math.abs(this.near(unit - eye)) / (this.n * 0.05));
  }
  offV(k: number): number {
    return Math.min(1, Math.abs(this.near(k - this.eye)) / 9);
  }
  /** From the columns to the wheels everything goes straight from its one place to the other one, seen from what one looks at: where that is now, in pixels from the front, where it is among the columns, and how far those lie apart. */
  readonly #way = { x: 0, from: 0, p: 1 };
  lookFrom(): void {
    const eye = this.wrap(this.eye);
    const isWord = Number.isInteger(this.eye);
    this.#way.from = this.inColumns(isWord ? this.cells[eye]!.middle : this.along(eye));
    this.#way.x = this.near((isWord ? this.unitOf(eye) : this.unit(eye)) - this.unit(this.wheel.at)) * this.pitch;
    this.#way.p = Math.max(this.span * this.look.s * WIDE_COLUMNS * this.closerAt(COLUMNS), 1) / this.n;
  }
  /** Among the columns, in pixels from the front. */
  fromColumns(unit: number): number {
    return this.#way.x + this.near(unit - this.#way.from) * this.#way.p;
  }
  /** On the wheels. */
  onWheels(k: number): number {
    return this.#way.x + this.near(k - this.eye) * this.pitch;
  }
}
