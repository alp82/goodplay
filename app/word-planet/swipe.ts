import type { Levels } from "./levels.ts";

/** A flick this fast, in pixels a millisecond, is enough. Whoever comes back with the finger stays. */
const [FLICK, BACK] = [0.3, -0.2];

/** A thumb that goes sideways leads one level out or in, and the picture goes along with it. */
export class Swipe {
  readonly #zoom: Levels;
  readonly #from: number;
  /** 1 nearer, for a thumb that goes to the left, or -1 out. */
  readonly #by: 1 | -1;
  readonly #wide: number;
  readonly #seen: [now: number, x: number][];
  /** `zoom` already knows where it goes. */
  constructor(zoom: Levels, { x, by, wide, now }: { x: number; by: 1 | -1; wide: number; now: number }) {
    [this.#zoom, this.#from, this.#by, this.#wide, this.#seen] = [zoom, x, by, wide, [[now, x]]];
    zoom.follow(0);
  }
  move(x: number, now: number): void {
    this.#zoom.follow(((this.#from - x) * this.#by) / (this.#wide * 0.6));
    this.#seen.push([now, x]);
    while (this.#seen.length > 3 && now - this.#seen[0]![0] > 90) this.#seen.shift();
  }
  /** Whether it goes there, and not back to where it was. */
  release(x: number, now: number, isLost: boolean): boolean {
    const [first, last] = [this.#seen[0]!, this.#seen.at(-1)!];
    const far = (this.#from - x) * this.#by;
    const speed = now - last[0] < 80 ? ((first[1] - last[1]) * this.#by) / Math.max(16, last[0] - first[0]) : 0;
    const isOn = !isLost && (speed > FLICK || (far > this.#wide * 0.2 && speed > BACK));
    this.#zoom.loose(isOn);
    return isOn;
  }
}
