import type { Moments } from "../moments.ts";
import { Light } from "./light/light.ts";
import { Moving } from "./moving.ts";
import { Names } from "./names/names.ts";
import { Signs } from "./signs/signs.ts";

/**
 * What answers on the planet and belongs to nothing that is read or pressed: the signs of the groups, the line around the names that are seen from far away, and the light on its edge.
 * The planet works without all of it. It comes later, and gives what takes it away again.
 */
export function playEffects(moments: Moments): () => void {
  const [moving, light, names, signs] = [new Moving(), new Light(), new Names(), new Signs()];
  const stops = [
    moments.hear((moment) => light.hear(moment)),
    moments.watch((sight) => {
      moving.tick(sight);
      light.tick(sight, moving);
      names.tick(sight);
      signs.tick(sight, moving);
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
