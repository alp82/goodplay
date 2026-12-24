import { clamp, type Point } from "../play.ts";

/** One moon, as something soft that has a weight. */
export interface Body<T> {
  own: T;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How large it is now, and how large it wants to be. */
  r: number;
  vr: number;
  size: number;
  mass: number;
  rest: Point;
  /** Longer across (`q1`) or along the rising diagonal (`q2`), as a part of its size, and how fast that changes. */
  q1: number;
  q2: number;
  p1: number;
  p2: number;
  /** How far its covers lag behind it, in pixels, and how fast that changes. */
  lx: number;
  ly: number;
  ux: number;
  uy: number;
  /** Which way it is drawn, and how strongly. */
  px: number;
  py: number;
  /** The tip that it stretches out that way, in pixels. It swings back when it has nothing to reach. */
  tip: number;
  vt: number;
  tx: number;
  ty: number;
  group: Group<T> | null;
  /** Its place around the middle of a group. */
  slot: number;
}
export interface Pair<T> {
  a: Body<T>;
  b: Body<T>;
  /** How far they flow into each other, in pixels, and how fast that changes. */
  k: number;
  vk: number;
  /** How many games both have, with all they are joined to, or null while nobody knows. */
  shared: number | null;
  stamp: number;
  isFalling: boolean;
  /** They were just parted and leave each other alone until they are apart. */
  isShy: boolean;
  /** For how long they still show that they could. */
  tease: number;
  /** How far they are apart, and how far they have been since they were parted. */
  gap: number;
  most: number;
}
/** Moons that are one. */
export interface Group<T> {
  list: Body<T>[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  rest: Point;
  /** From 0 to 1, how far they are one. It swings a little beyond. */
  e: number;
  ve: number;
  age: number;
  /** How large the world is that they share, once they are one. */
  size: number;
  /** How many games they share, or null while nobody knows. */
  count: number | null;
  turn: number;
  vt: number;
  q1: number;
  q2: number;
  p1: number;
  p2: number;
  lx: number;
  ly: number;
  ux: number;
  uy: number;
  /** From 0 to 1, how near the one that is pulled at is to coming off. */
  strain: number;
  flare: number;
}
/** What a hand holds: one moon, or all that are one. */
export interface Held<T> {
  body: Body<T> | null;
  group: Group<T> | null;
  at: Point;
  off: Point;
  anchor: Point;
  from: Point;
  /** Nobody holds it: it comes off by itself. */
  isGhost: boolean;
}
/** How they lie when they are one: how far each stands from the middle, and how far they flow into each other, in lengths of themselves. */
export interface Form {
  far(size: number, r: number, many: number): number;
  soft: number;
}

/** How the shared world grows with its games: a handful is a small one, a thousand a large one. */
export const sizeOfMany = (many: number): number => 0.74 + 0.4 * Math.min(1, Math.log10(1 + many) / 3);
export const turnTo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export function mean<K extends string>(list: Record<K, number>[], key: K): number {
  let sum = 0;
  for (const one of list) sum += one[key];
  return sum / (list.length || 1);
}

export const bodyOf = <T>(own: T, { x, y, size, mass }: Point & { size: number; mass: number }): Body<T> => ({
  own, x, y, vx: 0, vy: 0, r: size, vr: 0, size, mass, rest: { x, y }, q1: 0, q2: 0, p1: 0, p2: 0, lx: 0, ly: 0, ux: 0, uy: 0, px: 0, py: 0, tip: 0, vt: 0, tx: 1, ty: 0, group: null, slot: 0,
});

/** Towards a place, `w` how fast and `soft` how little it swings (1: not at all). */
export function spring(one: { x: number; y: number; vx: number; vy: number }, to: Point, { w, soft, h }: { w: number; soft: number; h: number }): void {
  one.vx += (w * w * (to.x - one.x) - 2 * soft * w * one.vx) * h;
  one.vy += (w * w * (to.y - one.y) - 2 * soft * w * one.vy) * h;
}
export function goes(one: { x: number; y: number; vx: number; vy: number }, h: number): void {
  one.x += one.vx * h;
  one.y += one.vy * h;
}
/** Makes it grow longer along a direction, or shorter with less than 0. */
export function squeeze(one: { p1: number; p2: number }, dx: number, dy: number, much: number): void {
  one.p1 += (dx * dx - dy * dy) * much * 0.5;
  one.p2 += 2 * dx * dy * much * 0.5;
}

type Soft = Pick<Body<unknown>, "q1" | "q2" | "p1" | "p2" | "lx" | "ly" | "ux" | "uy" | "vx" | "vy">;
/** What is soft wobbles after every push, and its covers lag behind. `before` is how fast it was. */
export function wobble(one: Soft, before: { vx: number; vy: number }, r: number, h: number): void {
  const [w, soft, most] = [19, 0.23, 0.34];
  // Fast ones are longer the way they go.
  const [sx, sy] = [one.vx / (r * 26), one.vy / (r * 26)];
  const much = Math.min(1, 0.12 / Math.max(0.0001, sx * sx + sy * sy));
  one.p1 += (w * w * ((sx * sx - sy * sy) * much - one.q1) - 2 * soft * w * one.p1) * h;
  one.p2 += (w * w * (2 * sx * sy * much - one.q2) - 2 * soft * w * one.p2) * h;
  one.q1 = clamp(one.q1 + one.p1 * h, -most, most);
  one.q2 = clamp(one.q2 + one.p2 * h, -most, most);
  const v = 16;
  one.ux += (before.vx - one.vx) * 0.42 + (-v * v * one.lx - 2 * 0.32 * v * one.ux) * h;
  one.uy += (before.vy - one.vy) * 0.42 + (-v * v * one.ly - 2 * 0.32 * v * one.uy) * h;
  one.lx = clamp(one.lx + one.ux * h, -0.45 * r, 0.45 * r);
  one.ly = clamp(one.ly + one.uy * h, -0.45 * r, 0.45 * r);
}

/** What a contact leaves behind: a wave through the skin of both. */
export interface Wave extends Point {
  age: number;
  much: number;
  r: number;
}
/** And what is left where a thread tore. */
export interface Torn extends Point {
  age: number;
  r: number;
  turn: number;
}
