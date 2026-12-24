import type { Globe } from "./globe.ts";
import { nearest, pointOf } from "./ground.ts";
import type { Hand } from "./motion.ts";

/** The cover below a pixel, or -1. Found covers stand in front of all others, and are larger than their place. */
export function under(globe: Globe, { x, y }: Hand): number {
  if (globe.searching > 0.5 && globe.leastFound > 0) {
    let best = { index: -1, away: Infinity };
    for (const index of globe.found) {
      const at = globe.screen(pointOf(globe.land, index), 0.012);
      const tall = globe.tallOf(index) / 2;
      if (at.facing < 0.05 || Math.abs(at.y - y) > tall || Math.abs(at.x - x) > tall * 0.75) continue;
      const away = Math.hypot(at.x - x, at.y - y);
      if (away < best.away) best = { index, away };
    }
    if (best.index >= 0) return best.index;
  }
  const ground = globe.ground(x, y);
  return ground ? nearest(globe.land, ground) : -1;
}
