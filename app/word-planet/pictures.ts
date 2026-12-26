/** The longest step between two pictures, in milliseconds. After a pause nothing jumps. */
const STEP = 50;

/** One picture after the other, for as long as somebody can see them. */
export class Pictures {
  readonly #draw: (now: number, since: number, isUnseen?: boolean) => void;
  #frame = 0;
  #last = performance.now();
  constructor(draw: (now: number, since: number, isUnseen?: boolean) => void) {
    this.#draw = draw;
    this.goOn();
  }
  goOn(): void {
    this.stop();
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#step);
  }
  readonly #step = (now: number): void => {
    this.#frame = requestAnimationFrame(this.#step);
    const since = Math.min(STEP, Math.max(0, now - this.#last));
    this.#last = now;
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
