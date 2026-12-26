import type { Glass } from "./paint/glass.ts";
import type { Color } from "./paint/looks.ts";
import type { Spot } from "./places.ts";

/** How thick the line is, how far its light reaches, and how strong that is, for a window of the usual size. */
const [THICK, AROUND, SOFT] = [1.6, 8, 0.4];
const PLATE: Color = [0.19, 0.15, 0.27];

/** Where a wall ends and begins again: a fine line of light between two columns, that fades towards both of its ends. */
export function seamOn(glass: Glass, { x, y, turn }: Spot, { long, color, alpha, s }: { long: number; color: Color; alpha: number; s: number }): void {
  const [r, g, b] = color;
  const light: Color = [r * 0.7 + 0.3, g * 0.7 + 0.3, b * 0.7 + 0.3];
  // One half fades downwards, and the other one is the same turned round.
  for (const by of [1, -1]) {
    const at = { x: x - (Math.sin(turn) * by * long) / 4, y: y + (Math.cos(turn) * by * long) / 4 };
    const look = { turn: by > 0 ? turn : turn + Math.PI, foot: 0 };
    glass.shape(at.x, at.y, THICK * s, long / 2, { ...look, alpha: alpha * SOFT, color, soft: AROUND * s });
    glass.shape(at.x, at.y, THICK * s, long / 2, { ...look, alpha, color: light });
  }
}
/** The place of a game that is still on its way. */
export const plateOn = (glass: Glass, { x, y, turn, w }: Spot & { w: number }, alpha = 1): void => glass.shape(x, y, w, w / 0.75, { turn, alpha: 0.6 * alpha, color: PLATE, round: w * 0.04 });
