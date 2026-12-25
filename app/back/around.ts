import type { Beside } from "./from.ts";

/** Where a cover hangs in the window, by its middle. */
export interface Hung {
  x: number;
  y: number;
  w: number;
  turn?: number | undefined;
}
/** So far to the sides and up or down a cover is still a neighbour, in widths of the one in the middle. */
const [WIDE, HIGH] = [7, 1.6];

/** How the others hang around one that will stand straight. */
export function besideOf(own: Hung, others: Iterable<Hung & { image: string | null | undefined }>): Beside[] {
  const [c, s] = [Math.cos(own.turn ?? 0), Math.sin(own.turn ?? 0)];
  return [...others].flatMap(({ image, x, y, w, turn = 0 }) => {
    const [dx, dy] = [(x - own.x) / own.w, (y - own.y) / own.w];
    const at = { x: round(dx * c + dy * s), y: round(dy * c - dx * s) };
    if (!image || Math.abs(at.x) > WIDE || Math.abs(at.y) > HIGH || Math.hypot(at.x, at.y) < 0.5) return [];
    return [{ image, ...at, w: round(w / own.w), turn: round(turn - (own.turn ?? 0)) }];
  }).toSorted((a, b) => Math.hypot(a.x, a.y * 2) - Math.hypot(b.x, b.y * 2)).slice(0, MOST);
}
const round = (value: number) => Math.round(value * 1e3) / 1e3;
/** Each is a picture for the page to show. */
const MOST = 16;
