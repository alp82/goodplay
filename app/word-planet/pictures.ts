import type { Play } from "./play.ts";

/** The longest step between two pictures, in milliseconds. After a pause nothing jumps. */
const STEP = 50;

/** One picture after the other, for as long as somebody can see them. */
export class Pictures {
  readonly #draw: (now: number, since: number) => void;
  #frame = 0;
  #last = performance.now();
  constructor(draw: (now: number, since: number) => void) {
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
  sleep(isAsleep: boolean, play: Play): void {
    play.pointer = null;
    if (isAsleep) this.stop();
    else this.goOn();
  }
  stop(): void {
    cancelAnimationFrame(this.#frame);
  }
}
