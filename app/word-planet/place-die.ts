import { OPEN, WHEELS } from "./groups.ts";
import { aroundOf, belowWhole, DIE } from "./look.ts";
import type { Parts } from "./parts.ts";
import { smooth } from "./play.ts";
import type { Round } from "./round.ts";
import type { Side } from "./side.ts";

/** How far it is from the middle of the die to that of the eye, in sizes of the die. */
const ASIDE = 2.24;

/** Whether the wall that is open, or that would open now, is one whose covers give something away. */
export function isSpoilerWall({ play: { secrets }, round, sky: { opened } }: Parts): boolean {
  return secrets.of(opened.is ? opened.list.map(({ word }) => word) : [round.words[round.center]!]) !== 0;
}

/** After a word of another length it takes so long to its place beside that one, in milliseconds. */
const FOLLOWS = 160;

/** Where the die lies: in the middle of the planet, and when that has gone down below the window, at its lower edge. Before a wall it lies beside the word. It has that place for itself: whether there is an eye beside it changes nothing. */
export class DiePlace {
  /** Half of how wide the word is that it lies beside, or null while there is none. */
  #half: number | null = null;

  put(parts: Parts, since: number): void {
    const { play: { wide, tall, calm }, round, side, spin: { die }, approach: { zoom: { at } }, sky: { opened: { m, foot } } } = parts;
    const { y, r, s } = round.look;
    const around = aroundOf(r, s);
    if (side) return placeAtThumb(parts, side);
    // The rings of an open tower reach furthest down. In a low window it makes itself small below them.
    const low = smooth(WHEELS, OPEN, at) * (1 - smooth(OPEN, 7.6, at)) * (1 - smooth(0.85, 1.2, s));
    die.r = (25 - 6 * low) * around;
    const beside = (half: number) => Math.min(wide / 2 - 120 * s, Math.max(wide * 0.225, half + 60 * s));
    const half = at > OPEN ? halfOf(round) : null;
    // Many words may pass before a wall, and it doesn't jump with each of them.
    this.#half = half === null || this.#half === null || calm ? half : this.#half + (half - this.#half) * (1 - Math.exp(-since / FOLLOWS));
    die.x = wide / 2 + Math.max(beside(this.#half ?? 0) * smooth(OPEN, 7.6, at), beside(foot?.half ?? 0) * smooth(0.1, 0.8, m));
    die.y = Math.min(tall - (40 - 15 * low) * s, y + 78 * around);
  }
}
const halfOf = (round: Round): number => round.play.glass.measure(round.words[round.center]!.text, round.wordSpot(round.center).size) / 2;

/** On a phone below the whole planet, then where a left thumb is, and before a wall where a right one is. */
function placeAtThumb(parts: Parts, side: Side): void {
  const { look: { s }, u } = side;
  const { play: { wide, tall }, spin: { die }, sky: { opened: { m } } } = parts;
  const e = smooth(0.1, 0.8, Math.max(u, Math.min(1, m)));
  die.r = DIE * s;
  const to = { x: 44 * s + (wide - 86 * s) * wallOf(parts, side), y: tall - 40 * s };
  const from = { x: wide / 2, y: belowWhole(side, side.crown) };
  [die.x, die.y] = [from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e];
}
/** On a phone: how far it is on its way to the wall, from 0 to 1. */
const wallOf = ({ sky: { opened: { m } } }: Parts, { tower: { full } }: Side): number => Math.max(smooth(0.05, 0.6, full), smooth(0.2, 1.1, m));
/** How far the eye is to the right of the die, in sizes of the die. Before the wall of a phone the die has the corner, and the eye stands to the left of it. */
export const besideDie = (parts: Parts): number => ASIDE * (parts.side ? 1 - 2 * wallOf(parts, parts.side) : 1);
