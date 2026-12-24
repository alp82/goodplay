import { OPEN, WHEELS } from "./groups.ts";
import type { Parts } from "./parts.ts";
import { smooth } from "./play.ts";
import type { Side } from "./side.ts";

/** Where the die lies, when everything before a wall up to `taken` belongs to something else: in the middle of the planet, and when that has gone down below the window, at its lower edge. Before a wall it lies beside the word. */
export function placeDie({ play: { wide, tall }, round, side, spin: { die }, approach: { zoom: { at } }, sky: { opened: { m, foot } } }: Parts, taken: number): void {
  const { y, s } = round.look;
  if (side) return placeAtThumb(side, die, { wide, tall, m });
  // The rings of an open tower reach furthest down. In a low window it makes itself small below them.
  const low = smooth(WHEELS, OPEN, at) * (1 - smooth(OPEN, 7.6, at)) * (1 - smooth(0.85, 1.2, s));
  die.r = (25 - 6 * low) * s;
  die.x = wide / 2 + Math.max(wide * 0.225 * smooth(OPEN, 7.6, at), Math.max(wide * 0.225, (foot?.half ?? 0) + 60 * s) * smooth(0.1, 0.8, m));
  // Behind the words something may stand already, and in a low window right below them.
  const isTight = smooth(5.6, 6, at) * (1 - smooth(130, 170, (tall - y) / s));
  die.x += Math.max(0, taken + 46 * s - die.x) * Math.max(smooth(6.3, 7.4, at), smooth(0.8, 1.6, m), isTight);
  die.y = Math.min(tall - (40 - 15 * low) * s, y + 78 * s);
}
/** On a phone in the middle of the planet, then where a left thumb is, and before a wall where a right one is. */
function placeAtThumb({ look: { y, s }, u, tower: { full } }: Side, die: { r: number; x: number; y: number }, { wide, tall, m }: { wide: number; tall: number; m: number }): void {
  const e = smooth(0.1, 0.8, Math.max(u, Math.min(1, m)));
  const wall = Math.max(smooth(0.05, 0.6, full), smooth(0.2, 1.1, m));
  const to = { x: 44 * s + (wide - 86 * s) * wall, y: tall - 40 * s };
  const from = { x: wide / 2, y: Math.min(y + 78, tall - 120) };
  [die.r, die.x, die.y] = [25 * s, from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e];
}
