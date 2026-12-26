import { COLUMNS } from "../../groups.ts";
import type { Sight } from "../../moments.ts";
import type { Color } from "../../paint/looks.ts";
import { clamp, smooth } from "../../play.ts";
import { INKS } from "../colors.ts";
import type { Lines } from "./lines.ts";

/** How bright the planet's own line stays under it. */
const RIM = 0.12;
/** The spring on which it is carried along. It comes back without going too far. */
const [PULLS, DAMPS] = [72, 15];
/** How far something gets towards where it belongs in that time, with so much haste. */
const soon = (seconds: number, haste: number): number => 1 - Math.exp(-seconds * haste);

/** One hair of light on the edge of the planet. It wanders with the turn, gets longer with speed, and gathers in the middle where a word stops. At rest it stands still. */
export class Hair {
  /** How far from the middle it is and how fast it goes there, how long it is to each side, and how bright. */
  #at = 0;
  #speed = 0;
  #long = 0;
  #strong = 0;
  #ink: Color = [1, 1, 1];
  /** How much of it has come since the effects are there. */
  #come = 0;

  /** `runs` is how fast the edge goes to the right, in pixels a second. */
  tick(sight: Sight, runs: number): void {
    const { scale: s, wide, tall, isPhone, word, since } = sight;
    const seconds = Math.min(0.05, since / 1000);
    const [view, fast] = [isPhone ? tall : wide, Math.abs(runs)];
    const much = soon(seconds, 3.8);
    const [r, g, b] = INKS[word.area][0];
    this.#ink = [this.#ink[0] + (r - this.#ink[0]) * much, this.#ink[1] + (g - this.#ink[1]) * much, this.#ink[2] + (b - this.#ink[2]) * much];
    this.#come = Math.min(1, this.#come + seconds / 0.6);
    const wants = clamp(runs * 0.2, -0.3 * view, 0.3 * view);
    for (let k = 0; k < 4; k += 1) {
      this.#speed += ((PULLS * (wants - this.#at) - DAMPS * this.#speed) * seconds) / 4;
      this.#at += (this.#speed * seconds) / 4;
    }
    const long = restOf(sight) + Math.min(0.46 * view, 0.34 * fast);
    this.#long += (long - this.#long) * soon(seconds, long > this.#long ? 9 : 3.4);
    // What gathers gets brighter, and calms down.
    const gathers = clamp((this.#long - long) / (240 * s), 0, 1);
    const strong = 0.86 + 0.3 * clamp((fast - 25 * s) / (1500 * s), 0, 1) ** 0.5 + 0.3 * gathers;
    this.#strong += (strong - this.#strong) * soon(seconds, 5);
  }

  put(lines: Lines, { ground, there, front, wide, inMoon, glass }: Sight): void {
    const much = smooth(0, 1, this.#come) * (1 - smooth(0.025, 0.3, inMoon)) * there;
    glass.rim = 1 - (1 - RIM) * smooth(0, 1, this.#come);
    if (much < 0.01) return;
    const r = ground.r - 0.8;
    const long = Math.min(this.#long, 1.4 * r);
    // Its bright place lies a little ahead, so that it is seen which way it goes.
    const lean = clamp(this.#at / (0.3 * wide), -1, 1) * 0.5;
    lines.put({
      path: (u) => {
        const turn = front + (this.#at + u * long) / r;
        return { x: ground.x + Math.sin(turn) * r, y: ground.y - Math.cos(turn) * r };
      },
      strong: (u) => this.#strong * much * Math.cos((((u - lean) / (u < lean ? 1 + lean : 1 - lean)) * Math.PI) / 2) ** 2.4,
      color: this.#ink, thick: 1.35,
    });
  }
}
/** At rest it is about as long as the word above which it lies. */
function restOf({ z, ground, scale: s, isPhone }: Sight): number {
  const long = z < 1.5 ? 0.2 * ground.r : (z < COLUMNS + 1 ? 170 : 150) * s;
  return long * (isPhone ? 0.62 : 1);
}
