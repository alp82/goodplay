import type { Color } from "../../paint/looks.ts";
import { clamp, smooth } from "../../play.ts";
import type { Paper } from "./paper.ts";

/** For how many seconds a name does something, and until when all of it is as it was. */
export const LONG = 1.7;
/** Draws one picture of a name: `t` is for how many seconds it has done something, or less than 0 while it rests, and `n` how often it did before. */
export type Act = (paper: Paper, t: number, n: number) => void;

export const EMBER: Color = [1, 0.36, 0.08];
export const GOLD: Color = [1, 0.74, 0.28];

/** A number between 0 and 1 that is always the same for the same two. */
export const hash = (a: number, b = 0): number => {
  const v = Math.sin(a * 12.9898 + b * 78.233 + 1.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Fast at first and slow at the end. */
export const out = (u: number): number => 1 - (1 - clamp(u, 0, 1)) ** 3;
/** Up and down again. */
export const bump = (u: number): number => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u));
/** Where the sun stands over a name, and how late it is. */
export function sunAt({ shape: { letters, head } }: Paper, t: number): { x: number; y: number; late: number } {
  const u = clamp(t / LONG, 0, 1);
  const [x0, x1] = [letters[0]!.x0 - 5, letters.at(-1)!.x1 + 5];
  return { x: x0 + (x1 - x0) * u, y: head - 3 - 7 * Math.sin(Math.PI * u), late: smooth(0.5, 0.9, u) };
}
