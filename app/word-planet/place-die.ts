import { OPEN, WHEELS } from "./groups.ts";
import { aroundOf, belowWhole, DIE } from "./look.ts";
import type { Parts } from "./parts.ts";
import { smooth } from "./play.ts";
import type { Side } from "./side.ts";

/** How far it is from the middle of the die to that of the eye, in sizes of the die. */
export const ASIDE = 2.24;

/** Whether the wall that is open, or that would open now, is one whose covers give something away. */
export function isSpoilerWall({ play: { secrets }, round, sky: { opened } }: Parts): boolean {
  return secrets.of(opened.is ? opened.list.map(({ word }) => word) : [round.words[round.center]!]) !== 0;
}

/** Where the die lies: in the middle of the planet, and when that has gone down below the window, at its lower edge. Before a wall it lies beside the word. `eye` says how much of the eye beside it is there. */
export function placeDie(parts: Parts, eye: number): void {
  const { play: { wide, tall, glass }, round, side, spin: { die }, approach: { zoom: { at } }, sky: { opened: { m, foot } } } = parts;
  const { y, r, s } = round.look;
  const around = aroundOf(r, s);
  if (side) return placeAtThumb(parts, side, eye);
  // The rings of an open tower reach furthest down. In a low window it makes itself small below them.
  const low = smooth(WHEELS, OPEN, at) * (1 - smooth(OPEN, 7.6, at)) * (1 - smooth(0.85, 1.2, s));
  die.r = (25 - 6 * low) * around;
  const beside = (half: number) => Math.min(wide / 2 - 120 * s, Math.max(wide * 0.225, half + 60 * s));
  const word = at > OPEN ? glass.measure(round.words[round.center]!.text, round.wordSpot(round.center).size) / 2 : 0;
  die.x = wide / 2 + Math.max(beside(word) * smooth(OPEN, 7.6, at), beside(foot?.half ?? 0) * smooth(0.1, 0.8, m));
  die.y = Math.min(tall - (40 - 15 * low) * s, y + 78 * around);
}
/** On a phone below the whole planet, then where a left thumb is, and before a wall where a right one is. There it leaves room for the eye where there are spoilers. */
function placeAtThumb(parts: Parts, side: Side, eye: number): void {
  const { look: { s }, u, tower: { full } } = side;
  const { play: { wide, tall }, spin: { die }, sky: { opened: { m } } } = parts;
  const e = smooth(0.1, 0.8, Math.max(u, Math.min(1, m)));
  const wall = Math.max(smooth(0.05, 0.6, full), smooth(0.2, 1.1, m));
  die.r = DIE * s;
  const to = { x: 44 * s + (wide - (isSpoilerWall(parts) ? 142 : 86) * s) * wall, y: tall - 40 * s };
  // Both together stand in the middle.
  const from = { x: wide / 2 - (die.r * ASIDE * eye) / 2, y: belowWhole(side, side.crown) };
  [die.x, die.y] = [from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e];
}
