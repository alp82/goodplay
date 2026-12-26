/** The longest step between two pictures, in milliseconds. After a pause nothing jumps. */
const STEP = 50;
/** Leave time for the last changes of light, names and covers, even on a slow screen. */
const SETTLES = 1_500;

type Rest = (now: number, since: number, settled: boolean) => boolean;

/** One picture after the other, for as long as somebody can see them. */
export class Pictures {
  readonly #draw: (now: number, since: number, isUnseen?: boolean) => void;
  readonly #rests: Rest | undefined;
  #quiet = 0;
  #frame = 0;
  #last = performance.now();
  constructor(draw: (now: number, since: number, isUnseen?: boolean) => void, rests?: Rest) {
    this.#rests = rests;
    this.#draw = draw;
    this.goOn();
  }
  readonly wake = (): void => {
    this.#quiet = 0;
  };
  goOn(): void {
    this.wake();
    this.stop();
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#step);
  }
  readonly #step = (now: number): void => {
    this.#frame = requestAnimationFrame(this.#step);
    const since = Math.min(STEP, Math.max(0, now - this.#last));
    this.#last = now;
    if (this.#rests) {
      const settled = this.#quiet >= SETTLES;
      if (!this.#rests(now, since, settled)) this.wake();
      else if (settled) return;
      else this.#quiet += since;
    }
    this.#draw(now, since);
  };
  /** One at once, in which no time passes. `isUnseen`: everything finds its place and the covers come, and nothing is painted. */
  draw(isUnseen = false): void {
    this.#draw(performance.now(), 0, isUnseen);
  }
  stop(): void {
    cancelAnimationFrame(this.#frame);
  }
}
