export interface Clock {
  now(): number;
  sleep(milliseconds: number): Promise<void>;
}

export const systemClock: Clock = {
  now: () => performance.now(),
  sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
};

/** Sleeps in short steps, so a run can be stopped during a long wait. */
export async function sleepUntil(clock: Clock, moment: number, signal: AbortSignal | undefined): Promise<void> {
  for (;;) {
    const left = moment - clock.now();
    if (left <= 0 || signal?.aborted) return;
    await clock.sleep(Math.min(left, 1000));
  }
}

/**
 * Starts tasks evenly spaced and never more than `maxOpen` at once.
 * The spacing carries a margin, so requests that start on time but arrive
 * bunched up still stay under the server's count.
 */
export class RateLimiter {
  readonly #spacing: number;
  readonly #maxOpen: number;
  readonly #clock: Clock;
  readonly #waiting: (() => void)[] = [];
  #open = 0;
  #nextStart = 0;

  constructor(options: { perSecond: number; maxOpen: number; clock?: Clock }) {
    this.#spacing = (1000 / options.perSecond) * 1.08;
    this.#maxOpen = options.maxOpen;
    this.#clock = options.clock ?? systemClock;
  }

  /** Nothing starts for this long, for when the server asks us to slow down. */
  pause(milliseconds: number): void {
    this.#nextStart = Math.max(this.#nextStart, this.#clock.now() + milliseconds);
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.#open >= this.#maxOpen) {
      await new Promise<void>((resolve) => this.#waiting.push(resolve));
    } else {
      this.#open += 1;
    }
    try {
      await this.#waitForTurn();
      return await task();
    } finally {
      const next = this.#waiting.shift();
      // The open slot goes straight to the next task in line.
      if (next) next();
      else this.#open -= 1;
    }
  }

  async #waitForTurn(): Promise<void> {
    for (;;) {
      const now = this.#clock.now();
      if (now >= this.#nextStart) {
        this.#nextStart = now + this.#spacing;
        return;
      }
      await this.#clock.sleep(this.#nextStart - now);
    }
  }
}
