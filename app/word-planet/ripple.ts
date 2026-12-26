import type { Drawn } from "./travel.ts";

// What happens between a game's page and its wall: the row that was seen beside the cover settles as one piece, and the wall grows around it, ring by ring. Only the rules are here, `landing.ts` moves everything.

export type Side = "wall" | "page";
/** Something on its way, and how much of it is seen. */
export interface Thing extends Drawn {
  seen: number;
}
/** Where a cover hangs, seen from the one that somebody opened: how many covers along the row, how many rows up (-) or down (+), and how far that is. */
export interface Near {
  along: number;
  down: number;
  ring: number;
}
/** After how many milliseconds something sets out and how much haste its spring has, and the same for its light. */
export interface Goes {
  wait: number;
  haste: number;
  lit: number;
  lights: number;
}

/** So long the words of the page have for themselves. */
const FIRST = 60;
/** Milliseconds from one ring to the next. */
const RING = 68;

/** All of the row sets out at once and with the same haste. So it stays a row on its way, and comes to rest in one movement. Only its light spreads from the cover outwards. */
export const rowGoes = (to: Side, { along }: Near): Goes =>
  to === "wall" ? { wait: FIRST, haste: 12, lit: FIRST + Math.abs(along) * 18, lights: 15 } : { wait: 0, haste: 12.5, lit: 70, lights: 13 };
/** Towards the page what hangs furthest away goes first, and nothing keeps the cover waiting. */
export const ringGoes = (to: Side, { ring }: Near): Goes => {
  const [wait, early] = [FIRST + 70 + ring * RING, Math.max(0, 4 - ring) * 16];
  return to === "wall" ? { wait, haste: 12, lit: wait, lights: 14 } : { wait: 0, haste: 13, lit: early, lights: 17 };
};
/** Where a cover of another row is while the page is there: almost at its place, a little smaller and a little nearer to the opened one. */
export const aside = (at: Drawn, own: Drawn): Thing => ({ ...at, x: at.x + (own.x - at.x) * 0.12, y: at.y + (own.y - at.y) * 0.12, size: at.size * 0.8, seen: 0 });

/** What isn't a cover comes up from a little lower, one after the other. */
export const PARTS = ["ground", "word", "die", "arrows"] as const;
export type Part = (typeof PARTS)[number];
const LATER: Record<Part, number> = { ground: 250, word: 340, die: 410, arrows: 450 };
/** On the way out the ground is the last one. On a phone covers hang behind it, and would shine through. */
const GROUND_GOES = 90;
export const partWaits = (to: Side, part: Part): number => (to === "wall" ? LATER[part] : part === "ground" ? GROUND_GOES : 0);
/** How far below its place it begins, in parts of the window. */
export const LOWER = 0.03;

/** A spring that comes to rest without going too far. `from` and `speed` are how far it is from there and how fast it goes. */
export function settles(from: number, speed: number, haste: number, seconds: number): [from: number, speed: number] {
  const push = speed + haste * from;
  const left = Math.exp(-haste * seconds);
  return [(from + push * seconds) * left, (speed - haste * push * seconds) * left];
}
