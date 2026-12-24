import type { Sight } from "../moments.ts";
import { COLUMNS, WHEELS } from "../groups.ts";

/** So near a level counts as reached, and slower than so many levels a second nobody moves any more. */
const [NEAR, SLOW] = [0.04, 0.5];
/** On the way out a sign is back when only so much of the way is left. */
const BACK = 0.2;
/** A place that is so many words away was jumped to. */
const JUMPS = 60;

/** What only several pictures in a row show: which way somebody goes, and how fast the edge runs. */
export class Moving {
  #z = Number.NaN;
  #at = 0;
  /** Nearer (1), further (-1), or neither. */
  goes: -1 | 0 | 1 = 0;
  /** How far the edge moved to the right in this picture, in pixels, and how fast it runs, in pixels a second. On a phone that is down. */
  drift = 0;
  runs = 0;
  /** Whether a sign may stand here: before the groups or the words, and on the way out to them just before it ends. Never on the way in, at a tower, a wall or a moon. */
  mayStand = false;

  tick({ z, to, at, since, pitch, inMoon }: Sight): void {
    const seconds = Math.max(0.001, since / 1000);
    if (Number.isNaN(this.#z)) [this.#z, this.#at] = [z, at];
    const speed = (z - this.#z) / seconds;
    this.goes = Math.abs(to - z) > NEAR || Math.abs(speed) > SLOW ? ((Math.sign(to - z) || Math.sign(speed)) as -1 | 0 | 1) : 0;
    // Whoever comes nearer moves the words as well, but that is no turning.
    const by = this.#at - at;
    this.drift = this.goes === 0 && Math.abs(by) < JUMPS ? by * pitch : 0;
    this.runs += (this.drift / seconds - this.runs) * (1 - Math.exp(-since / 50));
    [this.#z, this.#at] = [z, at];
    const isBack = this.goes < 0 && to >= COLUMNS && to <= WHEELS && z - to < BACK;
    const isThere = this.goes === 0 && z > COLUMNS - 0.3 && z < WHEELS + BACK;
    this.mayStand = inMoon === 0 && (isThere || isBack);
  }
}
