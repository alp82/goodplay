import type { Globe } from "./globe.ts";
import { nearest } from "./ground.ts";
import type { Hand } from "./motion.ts";

/** The cover below a pixel, or -1. When something was found, nothing else can be reached. There can be wide gaps between a few, so whoever has no pointer reaches so many times as far. */
export function under(globe: Globe, { x, y }: Hand, reach = 1): number {
  const { crowd } = globe;
  if (crowd.found?.length) {
    let best = { index: -1, near: -Infinity };
    for (const index of crowd.found) {
      const at = globe.spotOf(index);
      const tall = globe.tallOf(index) / 2;
      if (at.facing < 0.05 || Math.abs(at.y - y) > tall * reach || Math.abs(at.x - x) > tall * 0.75 * reach) continue;
      // While they fly, the one that is nearest to us lies on top.
      const near = crowd.outOf(index) * at.facing * 10 - Math.hypot(at.x - x, at.y - y) / tall;
      if (near > best.near) best = { index, near };
    }
    return best.index;
  }
  const ground = crowd.isHome ? globe.ground(x, y) : null;
  return ground ? nearest(globe.land, ground) : -1;
}
