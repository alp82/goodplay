import type { Path } from "./light.ts";
import type { Round } from "./round.ts";

/** From the top of a wheel along its edge to the side of the window. */
export function edgeOf(round: Round, ring: 0 | 1 | 2, way: number): Path {
  const { play: { wide }, look: { r, lands, areas } } = round;
  const far = way * Math.min(Math.PI, Math.asin(Math.min(0.98, wide / 2 / r)));
  const down = ring === 0 ? 0 : ring === 1 ? lands[0] : areas[0];
  return (t, out) => {
    const { x, y } = round.spotAt(t * far, -down);
    [out.x, out.y] = [x, y];
  };
}
