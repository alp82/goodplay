import type { Moments } from "../moments.ts";
import { Moving } from "./moving.ts";
import { Names } from "./names/names.ts";
import { Signs } from "./signs/signs.ts";

/**
 * What answers on the planet and belongs to nothing that is read or pressed: the signs of the groups, the shadows of the names from far away, and the light on its edge.
 * The planet works without all of it. It comes later, and gives what takes it away again.
 */
export function playEffects(moments: Moments): () => void {
  const [moving, names, signs] = [new Moving(), new Names(), new Signs()];
  return moments.watch((sight) => {
    moving.tick(sight);
    names.tick(sight);
    signs.tick(sight, moving);
  });
}
