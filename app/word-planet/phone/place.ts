import type { Ball } from "../look.ts";
import { mix, type Point, smooth } from "../play.ts";

/** A phone looks at the right side of the planet. */
export const RIGHT = Math.PI / 2;

/** Where something stands on a step: a cover by its middle, and a name by its left end. */
export interface Place extends Point {
  /** How large its letters are, or how wide a cover is. */
  size: number;
  turn: number;
  /** How much of it is there. Also what nobody sees has a place, which is where it comes from. */
  seen: number;
  light?: number;
  /** 1 while the two halves of a name stand below each other, and 0 beside each other. */
  stack?: number;
  /** 1 while they stand on the middle of the name, and 0 at its left end. */
  centre?: number;
  /** 1 while it lies below another cover, which hides it. */
  under?: number;
}
/** A line in the ground beside a word: its angle from the front, from where to where it goes, and how much of it is there. */
export interface Spoke {
  a: number;
  from: number;
  to: number;
  seen: number;
}
/** One of the heights at which the wheel rests. It knows a place for each thing, and says which of them can be seen. */
export interface Step {
  /** The place of the wheel that it shows. On the way that isn't the same on both steps, because each thing goes straight to where it will be. */
  at: number;
  ball(): Ball;
  /** Covers by `keyOf`. */
  covers(): number[];
  cover(k: number, j: number): Place;
  words(): number[];
  word(k: number): Place;
  names(): number[];
  name(g: number): Place;
  /** Where an area of the ground begins, as an angle from the front. */
  wedge(area: number): number;
  /** `k` is the line after word k, and `n + g` the one before the first word of group g. */
  spokes(): number[];
  spoke(id: number): Spoke;
}

/** Less of something nobody sees. */
const GONE = 0.01;
/** A word never has so many games. */
const KEYS = 65_536;
/** A cover is the j-th game of word k. */
export const keyOf = (k: number, j: number): number => k * KEYS + j;
export const wordOf = (key: number): number => Math.floor(key / KEYS);
export const nthOf = (key: number): number => key % KEYS;

/** The short way around, on a round of `all`. */
export const nearest = (o: number, all: number): number => o - Math.round(o / all) * all;

export const on = ({ x, y, r, front }: Ball, a: number, h: number): Point => ({ x: x + Math.sin(a + front) * (r + h), y: y - Math.cos(a + front) * (r + h) });
export const polar = ({ x, y, r, front }: Ball, at: Point): { a: number; h: number } => {
  const [dx, dy] = [at.x - x, at.y - y];
  return { a: nearest(Math.atan2(dx, -dy) - front, 2 * Math.PI), h: Math.hypot(dx, dy) - r };
};
/** What hides below another cover is a little smaller, so that nothing of it is seen. */
export const below = (place: Place): Place => ({ ...place, size: place.size * 0.9, under: 1 });
export const hidden = (at: Point, size: number, turn = 0): Place => ({ ...at, size, turn, seen: 0 });

/** The planet on two steps and in between. */
export interface Balls {
  a: Ball;
  b: Ball;
  now: Ball;
}
/** What is new comes later, and what goes is gone before the end. */
function seenBetween(from: number, to: number, t: number): number {
  if (from < GONE) return to < GONE ? 0 : to * smooth(0.2, 0.72, t);
  return to < GONE ? from * (1 - smooth(0.28, 0.8, t)) : mix(from, to, t);
}
/** A name that is there on one side only keeps its lines. */
function linesBetween(a: Place, b: Place, t: number): { stack: number; centre: number } {
  const [from, to] = [a.seen < GONE ? b : a, b.seen < GONE ? a : b];
  return { stack: mix(from.stack ?? 0, to.stack ?? 0, t), centre: mix(from.centre ?? 0, to.centre ?? 0, t) };
}
/** Between two places on the same wheel. Everything goes by the same measure, because somebody only comes nearer. What is new grows where it stands, or comes out from under something. `sized` is how far its size is. */
export function glide(a: Place, b: Place, t: number, { balls, tilt = 0, sized = t }: { balls: Balls | null; tilt?: number; sized?: number }): Place {
  const rest = {
    size: Math.max(0.1, a.size) * (Math.max(0.1, b.size) / Math.max(0.1, a.size)) ** sized,
    turn: mix(a.turn, b.turn, t) + tilt,
    seen: seenBetween(a.seen, b.seen, t),
    light: mix(a.light ?? 1, b.light ?? 1, t),
    under: mix(a.under ?? 0, b.under ?? 0, t),
    ...linesBetween(a, b, t),
  };
  if (!balls) return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), ...rest };
  const [from, to] = [polar(balls.a, a), polar(balls.b, b)];
  // The middle of the planet has no side.
  const start = from.h < -balls.a.r * 0.97 ? to.a : from.a;
  return { ...on(balls.now, start + nearest(to.a - start, 2 * Math.PI) * t, mix(from.h, to.h, t)), ...rest };
}
