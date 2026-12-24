import type { Point } from "../play.ts";
import type { Wall } from "../walls.ts";
import type { Body, Form, Group } from "./body.ts";
import { mean } from "./body.ts";
import type { Merge } from "./merge.ts";
import type { Moon } from "./moon.ts";

/** Two are a double world: what they share lies as a round world of its own in the skin that both have together. */
export const FORM: Form = { far: (size, r, many) => (many === 2 ? Math.max(0.68 * r, size - 0.32 * r) : 0.95 * r), soft: 0.8 };
/** How wide a cover is on a moon, in lengths of the moon. */
export const COVER = 0.385;
type Together = Group<Moon>;

/** How large the world is that they share. */
export const coreOf = (group: Together): number => mean(group.list, "size") * group.size * 0.98;

/** How far those that are one reach, from their middle to a side and up. */
export function reachOf(merge: Merge<Moon>, group: Together): Point {
  const [r, core, far, isPair] = [mean(group.list, "size"), coreOf(group), merge.far(group), group.list.length === 2];
  return { x: Math.max(core, far * (isPair ? 1 : 0.87) + r), y: isPair ? Math.max(core, r) : far + r };
}

/** How wide the covers are that several share. A few of them fill their world. */
export function coverOf({ games: { length }, isFew }: Wall, r: number): number {
  if (!isFew) return r * 0.43;
  return r * (length > 8 ? 0.4 : [0.8, 0.8, 0.56, 0.5, 0.5, 0.45, 0.45, 0.38, 0.38][length]!);
}

/** What a hand would take here: one of them, or in the middle all that are one. */
export function grasp(merge: Merge<Moon>, at: Point): { moon: Moon; isWhole: boolean } | null {
  for (const group of merge.groups) {
    const [x, y, core, size] = [at.x - group.x, at.y - group.y, coreOf(group), reachOf(merge, group)];
    const isOnOne = group.list.some((one) => Math.hypot(at.x - one.x, at.y - one.y) < one.r);
    if (!isOnOne && Math.hypot(x, y) >= core && Math.hypot(x / size.x, y / size.y) >= 1.04) continue;
    const toward = ({ slot }: Body<Moon>) => Math.cos(slot + group.turn) * x + Math.sin(slot + group.turn) * y;
    const near = group.list.reduce((best, one) => (toward(one) > toward(best) ? one : best));
    return { moon: near.own, isWhole: Math.hypot(x, y) < core * 0.86 };
  }
  let [least, best]: [number, Moon | null] = [0, null];
  for (const { own, group, x, y, r } of merge.bodies) {
    const away = Math.hypot(at.x - x, at.y - y) - r;
    if (!group && away < least) [least, best] = [away, own];
  }
  return best && { moon: best, isWhole: false };
}
