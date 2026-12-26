import { OPEN, WALL, WHEELS } from "./groups.ts";
import { aroundOf, belowWhole, DIE } from "./look.ts";
import type { Parts } from "./parts.ts";
import { BESIDE, roomBefore } from "./place-arrows.ts";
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
    // The arrows of the wall lie further out.
    const most = Math.min(wide / 2 - 120 * s, (at > OPEN || m > 0 ? roomBefore(parts.play, round.at(WALL))?.die : undefined) ?? Infinity);
    const beside = (half: number) => Math.min(most, Math.max(wide * 0.225, half + BESIDE * s));
    const half = at > OPEN ? halfOf(round) : null;
    // Many words may pass before a wall, and it doesn't jump with each of them.
    this.#half = half === null || this.#half === null || calm ? half : this.#half + (half - this.#half) * (1 - Math.exp(-since / FOLLOWS));
    die.x = wide / 2 + Math.max(beside(this.#half ?? 0) * smooth(OPEN, 7.6, at), beside(foot?.half ?? 0) * smooth(0.1, 0.8, m));
    die.y = Math.min(tall - (40 - 15 * low) * s, y + 78 * around);
  }
}
const halfOf = (round: Round): number => round.play.glass.measure(round.words[round.center]!.text, round.wordSpot(round.center).size) / 2;

/** On a phone below the whole planet, and before a wall where a right thumb is. Between those every place has something to read, and beside the names of groups as well. */
function placeAtThumb(parts: Parts, side: Side): void {
  const { frame: { s }, count, whole } = side;
  const { play: { wide, tall }, spin: { die }, sky: { opened: { m } } } = parts;
  const [leaves, wall, e] = [smooth(0.05, 0.35, count), smooth(0.4, 1.1, m), count > 1 ? 1 : smooth(0.1, 0.8, m)];
  die.r = DIE * s;
  die.alpha = (1 - whole.asides * (1 - wall)) * Math.max((1 - leaves) * (1 - smooth(0.05, 0.4, m) * (1 - wall)), wall, smooth(3.4, 3.9, count));
  // It goes down with the planet, which comes nearer.
  const from = { x: whole.ball().x, y: belowWhole(side, side.crown) + 40 * s * leaves };
  const to = { x: wide - 70 * s, y: tall - 40 * s };
  [die.x, die.y] = [from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e];
}
/** How far the eye is to the right of the die, in sizes of the die. On a phone the die has the corner, and the eye stands to the left of it. */
export const besideDie = ({ side }: Parts): number => (side ? -ASIDE : ASIDE);
