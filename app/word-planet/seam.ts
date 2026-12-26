/** Which way along the round: 1 is towards words with a higher number. */
export type Way = 1 | -1;

/**
 * Two parts of the round joined for a moment, so that the die brings a word from far away as if it stood a few places further on.
 * Whoever passes the seam doesn't see it: it lies where nothing is in sight, the words before it are those of the one part and the words behind it those of the other one.
 * It counts in places of the wheel, which are words as long as there is no seam.
 */
export class Seam {
  #n: number;
  /** Half a place, between two words, and what comes to a place behind it. */
  #at = 0;
  #way: Way = 1;
  #by = 0;
  isOn = false;
  /** The die still runs towards it, so it stays although nobody is near it. */
  isMeant = false;
  constructor(n: number) {
    this.#n = n;
  }
  /** So many words are on the round now. */
  counts(n: number): void {
    this.#n = n;
  }
  /** Behind `at`, seen that way, everything lies `by` places further on. */
  join(at: number, way: Way, by: number): void {
    [this.#at, this.#way, this.#by, this.isOn, this.isMeant] = [at, way, by, true, true];
  }
  /** By how much a place is off. */
  offAt(place: number): number {
    return this.isOn && (place - this.#at) * this.#way > 0 ? this.#by : 0;
  }
  /** The first place on the other side of it, seen from there. */
  beyond(place: number): number {
    return this.#at + (this.offAt(place) === 0 ? 0.5 : -0.5) * this.#way;
  }
  /** The nearest place where a word stands. */
  placeOf(k: number, from: number): number {
    const near = (to: number) => k - to + Math.round((from + to - k) / this.#n) * this.#n;
    if (!this.isOn) return near(0);
    let best = Infinity;
    // On either side it may only stand further around than the nearest place that it has without the seam.
    for (const by of [0, this.#by]) for (const more of [0, this.#n, -this.#n]) {
      const place = near(by) + more;
      if (this.offAt(place) === by && Math.abs(place - from) < Math.abs(best - from)) best = place;
    }
    return best;
  }
}
