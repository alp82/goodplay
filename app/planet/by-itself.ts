import type { Globe } from "./globe.ts";
import { clamp } from "./motion.ts";

/** Milliseconds that the planet turns by itself while nobody touches it. */
const TURNS_FOR = 45_000;
/** How far it turns in a millisecond. */
const PACE = 0.00004;
/** Slower than that, in milliseconds for a picture, it only moves when somebody moves it. */
const TOO_SLOW = 55;
/** Milliseconds in which all covers come together, and how far it turns meanwhile. */
const [RISES_IN, RISES_BY] = [1_800, 1.6];

/** What the planet does before anybody touches it: it comes together out of all its covers, and turns. */
export class ByItself {
  readonly #globe: Globe;
  #turnsUntil = 0;
  #rises: { since: number; from: number } | null = null;
  #pace = 16;

  constructor(globe: Globe) {
    this.#globe = globe;
  }

  get isTurning(): boolean {
    return performance.now() < this.#turnsUntil;
  }
  turns(): void {
    this.#turnsUntil = performance.now() + TURNS_FOR;
  }
  /** Somebody else leads now. What comes together still does. */
  stop(): void {
    this.#turnsUntil = 0;
  }
  rises(): void {
    this.#globe.landed = 0;
    this.#rises = { since: performance.now(), from: this.#globe.view.lon };
  }

  /** True while covers are still on their way. A flight says itself where it goes. */
  comeTogether(now: number, isFlying: boolean): boolean {
    if (!this.#rises) return false;
    const globe = this.#globe;
    globe.landed = clamp((now - this.#rises.since) / RISES_IN, 0, 1);
    if (!isFlying && this.#turnsUntil > 0) globe.view.lon = this.#rises.from - (1 - globe.landed) ** 3 * RISES_BY;
    if (globe.landed === 1) this.#rises = null;
    return true;
  }

  /** One step further, and whether it turns at all. */
  turn(now: number, since: number): boolean {
    if (now >= this.#turnsUntil || this.#rises) return false;
    this.#globe.view.lon += since * PACE;
    this.#pace += (since - this.#pace) * 0.1;
    if (this.#pace > TOO_SLOW) this.stop();
    return true;
  }
}
