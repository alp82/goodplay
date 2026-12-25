import type { Side } from "../side.ts";
import { nearest } from "./place.ts";
import { evenly, type Units } from "./units.ts";

/** So many milliseconds an area takes to the middle, but for a third, when nothing else leads it there. */
const SOFT = 130;

/**
 * Which area the fan shows. The wheel stops at words, and an area is only as it should be when its middle is in front. So the fan slides on the wheel by a part of an area:
 * under a hand it stays as it is, and while the wheel runs out it comes to the middle at the same time.
 */
export class Slide {
  readonly #side: Side;
  readonly units: Units;
  /** How far it is ahead of the wheel, in areas. */
  #by = 0;
  /** A hint leans it so far, in areas. */
  pull = 0;
  /** Where the wheel ran from, and what `by` was then. */
  #run: { to: number; unit: number; by: number } | null = null;
  constructor(side: Side, areas: { from: number; to: number }[]) {
    this.#side = side;
    this.units = evenly(areas, side.n);
  }
  #home(at: number): number {
    const unit = this.units.of(at);
    return Math.round(unit) - unit;
  }
  /** Which area is in the middle, with parts of one. */
  turnAt(at: number): number {
    return this.units.of(at) + this.#by + this.pull;
  }
  /** A hand is there, and has it from where the hint has leant it. */
  taken(): void {
    [this.#by, this.pull] = [this.#by + this.pull, 0];
  }
  /** Turns it to a place of the wheel, a part of the way. */
  leans(to: number, part: number, most: number): void {
    const { wheel } = this.#side;
    const now = this.turnAt(wheel.at);
    const away = nearest(Math.round(this.units.of(to)) - now, this.units.all);
    wheel.put(to);
    this.#by = nearest(now + Math.max(-most, Math.min(most, away * part)) - this.units.of(to), this.units.all);
  }
  /** Nobody has seen a way there. */
  stands(at: number): void {
    [this.#by, this.#run] = [this.#home(at), null];
  }
  /** `at` is the place that the fan shows. `aim` is where the die brings the wheel, or null. */
  tick(since: number, { at, aim, isSeen }: { at: number; aim: number | null; isSeen: boolean }): void {
    const { wheel } = this.#side;
    if (!isSeen) return this.stands(at);
    if (wheel.held >= 0 || wheel.isPushed) return void (this.#run = null);
    const { rest } = wheel;
    if (wheel.isRunning) {
      if (this.#run?.to !== rest) this.#run = { to: rest, unit: this.units.of(wheel.at), by: this.#by };
      const { unit, by } = this.#run;
      const far = this.units.of(rest) - unit;
      if (Math.abs(far) > 1e-3) return void (this.#by = by + ((this.units.of(wheel.at) - unit) / far) * (this.#home(rest) - by));
    }
    this.#run = null;
    this.#by += (this.#home(aim ?? at) - this.#by) * (1 - Math.exp(-since / SOFT));
  }
}
