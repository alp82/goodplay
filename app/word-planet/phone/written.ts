import type { Color } from "../paint/looks.ts";
import { mix, type Point, smooth } from "../play.ts";
import type { Known } from "../travel.ts";
import type { Frame } from "./frame.ts";
import type { Place } from "./place.ts";

/** How far one line is below the other, in sizes of its letters. */
const LINE = 1.1;

interface Look {
  color: Color;
  alpha: number;
  halo?: number;
}
/** Where a name stands in this picture: its middle, half of how wide and how high it is, and how it is turned. */
export interface Written extends Point {
  half: number;
  high: number;
  turn: number;
}

/** Writes a name whose two halves stand beside each other or below each other. Between both the second one goes at the end of the line and comes below it, so that nothing crosses the first one. */
export function write(frame: Frame, known: Known, text: string, place: Place, look: Look): Written {
  const { play } = frame.side;
  const { x, y, size, turn, stack = 0, centre = 0 } = place;
  const parts = stack < 0.001 ? [text] : frame.halves(text);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (along: number, down: number): Point => ({ x: x + along * c - down * s, y: y + along * s + down * c });
  const say = (part: string, wide: number, { along, down, alpha }: { along: number; down: number; alpha: number }) => {
    if (alpha < 0.01) return;
    const spot = at(along + wide / 2, down);
    play.say({ ...known, key: `${known.key} ${part}` }, part, { ...spot, size }, { ...look, turn, alpha: look.alpha * alpha });
  };
  const w = frame.width(text, size, parts.length === 1 ? 0 : stack);
  if (parts.length === 1) say(text, w, { along: 0, down: 0, alpha: 1 });
  else {
    const [one, two, first, second] = [frame.width(text, size), frame.width(text, size, 1), frame.measure(parts[0]!, size), frame.measure(parts[1]!, size)];
    const down = (LINE * size * smooth(0.1, 0.9, stack)) / 2;
    const middle = (half: number) => (centre * (two - half) * stack) / 2;
    say(parts[0]!, first, { along: middle(first), down: -down, alpha: 1 });
    say(parts[1]!, second, { along: one - second, down: -down, alpha: smooth(0.4, 0, stack) });
    say(parts[1]!, second, { along: middle(second), down, alpha: smooth(0.5, 1, stack) });
  }
  return { ...at(w / 2, 0), half: w / 2, high: size * (parts.length === 1 ? 0.6 : mix(0.6, 1.15, stack)), turn };
}
