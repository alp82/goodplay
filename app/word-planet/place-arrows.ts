import type { Foot } from "./moons/opened.ts";
import { type Look, lookAt, seat } from "./look.ts";
import { WALL } from "./groups.ts";
import { clamp, type Play } from "./play.ts";
import type { Round } from "./round.ts";

// All in pixels of the window that everything here was drawn for, unless it says something else.

/** How far their middle is from the side of the window, and how long half of one is. */
const [EDGE, HALF] = [92, 35];
/** Half of the room that a finger needs, in real pixels, and how far that may reach into the air above the line. */
const [FINGER, AIR] = [23, 6];
/** What the die needs beside a word, from the word to its own middle, and with the eye from there to the right, in its own sizes. */
export const BESIDE = 60;
const [DIE, WITH_EYE, GAP] = [25, 3.3, 14];
/** A word needs at least so much on each side of the middle. */
const WORD = 80;

/** Where the word of a wall stands: a circle around the middle of the planet, a little below its edge. */
export interface Curve {
  x: number;
  y: number;
  r: number;
}
export const curveOf = ({ x, y, r, s, word }: Look): Curve => ({ x, y, r: r - word.deep - 6 * s });
export const footCurve = ({ x, y, r }: Foot): Curve => ({ x, y, r });

/** How far to the left and to the right of the middle the arrows of a wall lie on that curve, how long half of one is, and what they leave to the die and to the word on each side of the middle. */
export interface Room {
  aside: number;
  half: number;
  die: number;
  word: number;
}
/** They lie as far out as the curve is above the line. Null where a window is so low that nothing has room there. */
export function roomFor({ wide, tall }: Pick<Play, "wide" | "tall">, { y, r }: Curve, s: number): Room | null {
  const falls = tall + AIR - FINGER - (y - r);
  if (falls <= 0) return null;
  const half = Math.max(22, HALF * s);
  const aside = Math.min(wide / 2 - Math.max(half + 8, EDGE * s), Math.sqrt(r ** 2 - Math.max(0, r - falls) ** 2));
  const die = aside - half - GAP * s - DIE * s * WITH_EYE;
  const word = die - BESIDE * s;
  return word < WORD * s ? null : { aside, half, die, word };
}
/** The curve at rest before the wall, from the look there. */
export const roomBefore = (play: Pick<Play, "wide" | "tall">, wall: Look): Room | null => roomFor(play, curveOf(wall), wall.s);
/** Where one of them lies on the curve as it is now. */
export function arrowAt({ x, y, r }: Curve, { aside }: Room, way: 1 | -1): { x: number; y: number; turn: number } {
  const turn = way * Math.asin(clamp(aside / r, 0, 1));
  const at = seat({ x: 0, y: 0 }, r, turn);
  return { x: x - at.x, y: y - at.y, turn };
}
/** How large the word of an open tower may be: before the wall the die and the arrows lie beside it. */
export function wordRoom(round: Round, room: number): number {
  const { full } = round.tower;
  const beside = full > 0 ? roomBefore(round.play, lookAt(round, WALL)) : null;
  return beside ? Math.min(room, room + (2 * beside.word - room) * full) : room;
}
