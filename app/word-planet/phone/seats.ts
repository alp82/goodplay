import type { Side } from "../side.ts";
import { THERE } from "../levels.ts";
import { clamp } from "../play.ts";
import { nearest } from "./place.ts";
import { turnedAt } from "./whole.ts";

/** So many milliseconds what lies elsewhere takes to its new place, but for a third. */
const SOFT = 110;

/** Somebody comes nearer to a place of the wheel, or goes away to one: from which place and which step, and over how much of a step the wheel turns there. */
interface Way {
  step: number;
  by: 1 | -1;
  from: number;
  to: number;
  count: number;
  long: number;
}
interface Seat {
  /** The place that this step shows, or null for that of the wheel. */
  at: number | null;
  /** How far it still is from that. */
  late: number;
}

/**
 * Which place of the wheel each step shows. At rest that is the one where the wheel stands.
 * On the way from one step to the next the one shows what was in the middle, and the other what is going to be there. So each thing goes straight from its one place to its other one, and whoever turns round midway finds everything where it was.
 */
export class Seats {
  readonly #side: Side;
  readonly #seats: Seat[] = Array.from({ length: 5 }, () => ({ at: null, late: 0 }));
  #way: Way | null = null;
  constructor(side: Side) {
    this.#side = side;
  }
  get isOn(): boolean {
    return this.#way !== null;
  }
  /** Where the wheel is going to stand. */
  get to(): number | null {
    return this.#way?.to ?? null;
  }
  placeOf(step: number): number {
    const { at, late } = this.#seats[step]!;
    return (at ?? this.#side.wheel.at) + late;
  }
  #isSeen(step: number): boolean {
    return Math.abs(this.#side.count - step) < 0.999;
  }
  #sets(step: number, at: number | null): void {
    const was = this.placeOf(step);
    const seat = this.#seats[step]!;
    seat.at = at;
    seat.late = this.#isSeen(step) ? nearest(was - (at ?? this.#side.wheel.at), this.#side.n) : 0;
  }

  /** From which step somebody goes on that way now. Whoever turns round when they have hardly left a step comes back to it from the next one. */
  leaves(by: 1 | -1): number {
    const { count } = this.#side;
    const way = this.#way;
    if (way && way.by !== by && Math.abs(count - way.step) <= THERE) return way.step + way.by;
    return by > 0 ? Math.floor(count + THERE) : Math.ceil(count - THERE);
  }
  /** `by` is 1 nearer, and -1 away. The step that one leaves goes on showing what it shows. */
  leads(place: number, by: 1 | -1): void {
    const { count, wheel, n } = this.#side;
    const to = wheel.at + nearest(place - wheel.at, n);
    const left = this.leaves(by);
    for (const step of this.#seats.keys()) {
      const isAhead = (step - left) * by > 0;
      this.#sets(step, isAhead ? to : this.placeOf(step));
    }
    // Nearer it never turns all at once, and out again it is back in time, even if somebody turns round when they have hardly come nearer.
    const rest = clamp(Math.abs(left + by - count), by > 0 ? 0.3 : 0.02, 1);
    this.#way = { step: left, by, from: wheel.at, to, count, long: 0.86 * rest };
  }
  /** Back to what the step showed from which one comes nearer. */
  turnsBack(): void {
    this.leads(this.placeOf(Math.max(0, this.leaves(-1) - 1)), -1);
  }
  loose(): void {
    if (!this.#way) return;
    // What is mostly in sight stays where it is.
    const near = Math.round(this.#side.count);
    if (near > 0) this.#side.wheel.put(this.placeOf(near));
    this.#way = null;
    for (const step of this.#seats.keys()) this.#sets(step, null);
  }
  /** Everything stands. Gives the word that the wheel still has to go to, or null. */
  stops(): number | null {
    if (!this.#way) return null;
    this.loose();
    const { count, wheel: { at } } = this.#side;
    const to = Math.round(at);
    return count > 0.5 && Math.abs(at - to) > 0.001 ? to : null;
  }
  /** After each change of height the wheel turns as far as somebody has come. */
  keep(): void {
    if (!this.#way) return;
    const { from, to, count, long } = this.#way;
    const e = turnedAt(0.86 * clamp(Math.abs(this.#side.count - count) / long, 0, 1));
    const side = this.#side;
    side.wheel.put(count < 1 || side.count < 1 ? side.whole.between(from, to, e) : from + (to - from) * e);
  }
  tick(since: number): void {
    const left = Math.exp(-since / SOFT);
    for (const [step, seat] of this.#seats.entries()) {
      seat.late = this.#isSeen(step) ? seat.late * left : 0;
      if (Math.abs(seat.late) < 0.002) seat.late = 0;
    }
  }
}
