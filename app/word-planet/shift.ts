/** Milliseconds in which a cover goes, in which another one comes, and by how much the right edge of the window is later than the left one. */
const [GOES, COMES, WAVE] = [170, 260, 180];
const out = (part: number) => 1 - (1 - part) ** 3;

/** When a filter changes, covers that have no place any more shrink away in a wave from the left, and those that take their places grow. */
export class Shift {
  #leave: ReadonlySet<number> = new Set();
  #come: ReadonlySet<number> = new Set();
  #since = -Infinity;
  #swapped = -Infinity;
  #now = 0;
  #swap: (() => ReadonlySet<number>) | null = null;
  readonly #isCalm: boolean;
  readonly #wide: () => number;
  constructor(isCalm: boolean, wide: () => number) {
    [this.#isCalm, this.#wide] = [isCalm, wide];
  }

  /** `swap` puts the others in place once the first ones are gone, and says which are new. */
  begin(leave: ReadonlySet<number>, swap: () => ReadonlySet<number>): void {
    [this.#leave, this.#swap] = [leave, swap];
    const now = performance.now();
    // What is still going goes on, for whatever was chosen last.
    if (now - this.#since > GOES + WAVE) this.#since = this.#isCalm ? -Infinity : now;
  }
  /** Once in every picture. */
  tick(): void {
    this.#now = performance.now();
    if (!this.#swap || this.#now - this.#since < GOES + WAVE) return;
    this.#come = this.#swap();
    this.#swap = null;
    this.#leave = new Set();
    this.#swapped = this.#isCalm ? -Infinity : this.#now;
  }
  /** How large a cover is now, from 0 to 1. */
  of(game: number, x: number): number {
    const late = Math.min(1, Math.max(0, x / this.#wide())) * WAVE;
    const part = (since: number, takes: number) => Math.min(1, Math.max(0, (this.#now - since - late) / takes));
    if (this.#swap && this.#leave.has(game)) return 1 - part(this.#since, GOES) ** 2;
    return this.#come.has(game) ? out(part(this.#swapped, COMES)) : 1;
  }
}
