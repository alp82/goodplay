import { WALL } from "./groups.ts";
import type { Parts } from "./parts.ts";
import { clamp, type Hit, type Point } from "./play.ts";
import { GAP } from "./sizes.ts";
import type { Wall } from "./walls.ts";

/** The wall that somebody stands before, or null when there is none. */
function wallBefore({ walls, approach: { zoom }, sky: { opened } }: Parts): Wall | null {
  if (opened.is) return opened.m > 1.9 ? opened.wall : null;
  return zoom.to === WALL && zoom.at > WALL - 0.1 ? walls.center : null;
}

/** Turns the wall at once, until what hangs at `from` is as near to `to` as it gets: right above or below that place, and on a phone beside it. Says where it hangs then. */
export function turnTo(parts: Parts, from: Hit, to: Point): Point {
  const { round, side, play } = parts;
  const wall = wallBefore(parts);
  if (!wall) return from;
  if (side) {
    // Whoever has scrolled down on the page has the cover above the window, and there nobody would see where it hangs.
    const y = clamp(to.y, side.spotOf(1, -1).y, side.spotOf(1, 1).y);
    return { x: from.x, y: from.y - wall.rolls((from.y - y) / side.wallDown) * side.wallDown };
  }
  const { x, y, r } = round.at(WALL);
  const [turn, high] = [Math.atan2(from.x - x, y - from.y), Math.hypot(from.x - x, from.y - y)];
  const one = (round.wallTile * (1 + GAP)) / r;
  const goal = Math.asin(clamp((clamp(to.x, from.w / 2, play.wide - from.w / 2) - x) / high, -1, 1));
  const is = turn - wall.rolls((turn - goal) / one) * one;
  return { x: x + Math.sin(is) * high, y: y - Math.cos(is) * high };
}
