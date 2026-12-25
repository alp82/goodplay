import { clamp, smooth } from "../../play.ts";
import type { Melted } from "./melt.ts";
import { SHEETS } from "./sheets.ts";

/** One sign goes over into the next one in so many milliseconds, and quicker by so much when another one waits already. */
const [TAKES, HURRY] = [300, 1.7];
/** Between these speeds, in pixels a second, it is blurred over so many of its own pixels. And over so many at least while it is neither the one nor the other. */
const [SLOW, QUICK, BLUR, LEAST] = [120, 2600, 12, 5];
/** How quickly it follows, in milliseconds: how blurred it is, where it stands, and how it comes and goes. */
const [SHARPENS, STANDS, COMES, GOES] = [110, 130, 120, 70];
/** So much more it is blurred in a millisecond at most. */
const BLURS = 0.042;
/** So near its place it is there: in pixels, and in how large its own are. */
const NEAR = { x: 0.6, y: 0.6, cell: 0.02 };

/** A picture of a sign: which sheet, and which step of it. */
interface Shown {
  name: string;
  step: number;
}
const restOf = (name: string): Shown => ({ name, step: SHEETS[name]!.parts.stay[0] });

/**
 * The one sign that is there while the wheel is quick. It goes over from the sign of one group into that of the next, and it can turn round at any moment, because each picture only goes on from the last one.
 * It knows neither the wheel nor the window. Who begins and ends it is up to `sky-sign.ts`.
 */
export class Melting {
  isOn = false;
  #from: Shown = { name: "", step: 0 };
  #to: Shown = { name: "", step: 0 };
  /** How far it has gone from the one to the other. */
  #t = 1;
  #blur = 0;
  #lean = 0;
  #seen = 0;
  /** Where it stands, how large its pixels are, and how fast it is lifted when it goes. */
  readonly #at = { x: 0, y: 0, cell: 1 };
  #lift: number | null = null;
  #isThere = false;

  /** It goes on from what stands there, or comes out of nothing. */
  begins(name: string, at: { x: number; y: number; cell: number }, shown: Shown | null): void {
    // Somebody may have caught that one in the middle of a movement. From there it goes over into the next one.
    this.#from = this.#to = shown ?? restOf(name);
    [this.#t, this.#seen, this.#blur, this.#lean, this.#lift, this.isOn] = [1, shown ? 1 : 0, shown ? 0 : BLUR, 0, null, true];
    Object.assign(this.#at, at);
  }
  /** It isn't needed here any more. */
  goes(lift = 0): void {
    this.#lift ??= lift;
  }
  /** The sign that it is now, if it is quite sharp and stands. */
  get rested(): string | null {
    return this.#t === 1 && this.#blur < 0.6 && this.#seen > 0.98 && this.#isThere ? this.#to.name : null;
  }

  /** `name` is the sign that it should become, `at` its place, and `runs` how fast the edge goes to the right, in pixels of the window that it was drawn for. */
  tick(since: number, { name, at, runs }: { name: string | null; at: { x: number; y: number; cell: number } | null; runs: number }): void {
    const near = (takes: number) => 1 - Math.exp(-since / takes);
    if (name && this.#lift === null) this.#melts(name, since);
    const isThere = this.#lift === null && at !== null;
    this.#seen += ((isThere ? 1 : 0) - this.#seen) * near(isThere ? COMES : GOES);
    if (!isThere && this.#seen < 0.02) this.isOn = false;
    if (this.#lift !== null) this.#at.y -= this.#lift * since;
    const middle = 4 * this.#t * (1 - this.#t);
    const blur = Math.max(BLUR * smooth(SLOW, QUICK, Math.abs(runs)), LEAST * middle);
    // It may begin on a wheel that is quick already, and a sharp sign isn't blurred at once.
    this.#blur += Math.min((blur - this.#blur) * near(blur > this.#blur ? SHARPENS / 2 : SHARPENS), BLURS * since);
    this.#lean += (clamp(runs / 900, -1, 1) - this.#lean) * near(SHARPENS);
    this.#isThere = at !== null;
    if (!at) return;
    for (const key of ["x", "y", "cell"] as const) {
      this.#at[key] += (at[key] - this.#at[key]) * near(STANDS);
      if (Math.abs(this.#at[key] - at[key]) < NEAR[key]) this.#at[key] = at[key];
      else this.#isThere = false;
    }
  }
  /** On to that one, or back if it is the one that it comes from. What it has begun it ends otherwise, so that it always flows on, however quickly the groups pass. */
  #melts(name: string, since: number): void {
    const isWay = name === this.#to.name || name === this.#from.name;
    const way = name === this.#from.name && name !== this.#to.name ? -1 : 1;
    this.#t = clamp(this.#t + (way * since * (isWay ? 1 : HURRY)) / TAKES, 0, 1);
    // Back where it came from it is that one again.
    if (way < 0 && this.#t === 0) [this.#from, this.#to, this.#t] = [this.#to, this.#from, 1];
    if (isWay || (this.#t > 0 && this.#t < 1)) return;
    [this.#from, this.#to, this.#t] = [this.#t === 1 ? this.#to : this.#from, restOf(name), 0];
  }

  get picture(): Melted {
    const { x, y, cell } = this.#at;
    return { from: this.#from, to: this.#to, t: smooth(0, 1, this.#t), blur: this.#blur, lean: this.#lean, seen: this.#seen, x, y, cell };
  }
}
