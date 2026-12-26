import { colorOf } from "./draw-words.ts";
import { THERE } from "./paint/glass.ts";
import type { Color } from "./paint/looks.ts";
import type { Parts } from "./parts.ts";
import { smooth } from "./play.ts";

const NIGHT: Color = [0.33, 0.23, 0.5];

/** The night behind the planet. It takes a little of the color of what one looks at. */
export class Night {
  readonly tint: [number, number, number] = [...NIGHT];

  /** `turn` is how far the stars have turned. */
  falls({ play: { glass, landing }, round, sky }: Parts, since: number, turn: number): void {
    const { look: { x, y, r, z } } = round;
    const color = colorOf((sky.opened.list.at(-1)?.word ?? round.words[round.center]!).area);
    const slow = 1 - Math.exp(-since / 220);
    for (const k of [0, 1, 2] as const) this.tint[k] += (color[k] * 0.55 + NIGHT[k] * 0.45 - this.tint[k]) * slow;
    glass.tint = this.tint;
    glass.comes = THERE;
    // The light around the planet comes with it.
    const { down, seen } = landing.part("ground");
    glass.ground = [x, y + down, r, seen];
    // Moons stand in a sky with stars, wherever one is.
    glass.stars = Math.max(1 - smooth(2, 5, z), 0.75 * round.crown);
    glass.turn = turn;
  }
}
