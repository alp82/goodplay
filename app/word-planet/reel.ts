/** After the last notch it swings so often a second, and comes to rest so quickly. */
const [SWING, CALMS] = [8.4, 0.4];

/** One wheel that the die throws: it takes up speed, runs out as something heavy does, passes the last notch, and swings into its place. In pixels along its rim, and seconds. */
export class Reel {
  way: 1 | -1 = 1;
  #first = 0;
  #top = 0;
  #last = 0;
  #notch = 0;
  #up = 0;
  end = 0;
  far = 0;
  /** From this moment on it is on the way to its aim. Before that it only runs. */
  turns = 0;

  /** `speed` is what it has already, `far` how far it should go in all, `notch` how long its last one is, and `up` how long it takes up speed. */
  set(way: 1 | -1, { speed, far, end, notch, up, turns }: { speed: number; far: number; end: number; notch: number; up: number; turns: number }): void {
    [this.way, this.#first, this.end, this.#up, this.turns] = [way, speed * way, end, up, turns];
    [this.#notch, this.#last] = [notch * 0.36, notch * 3.7];
    const run = end - up;
    this.#top = Math.max(this.#last * 1.4, (far - this.#notch - (up * this.#first) / 2 - (run * this.#last * 2) / 3) / (up / 2 + run / 3));
    // Exactly as far as it goes.
    this.far = (up * (this.#first + this.#top)) / 2 + run * (this.#last + (this.#top - this.#last) / 3) + this.#notch;
  }

  /** How far it has gone after so many seconds. */
  gone(t: number): number {
    const [up, run] = [this.#up, this.end - this.#up];
    if (t <= 0) return 0;
    if (t < up) {
      const u = t / up;
      return up * (this.#first * u + (this.#top - this.#first) * (u ** 3 - u ** 4 / 2));
    }
    const first = (up * (this.#first + this.#top)) / 2;
    if (t < this.end) {
      const u = (t - up) / run;
      return first + run * (this.#last * u + ((this.#top - this.#last) * (1 - (1 - u) ** 3)) / 3);
    }
    const own = SWING * Math.sqrt(1 - CALMS * CALMS);
    const s = t - this.end;
    return this.far - Math.exp(-CALMS * SWING * s) * (this.#notch * Math.cos(own * s) + ((CALMS * SWING * this.#notch - this.#last) / own) * Math.sin(own * s));
  }
}
