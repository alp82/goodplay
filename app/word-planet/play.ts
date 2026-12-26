import type { Book } from "./book.ts";
import type { Hints } from "./hints.ts";
import type { Landing } from "./landing.ts";
import type { Label, Moments } from "./moments.ts";
import type { Arrow } from "./paint/arrow.ts";
import type { Glass } from "./paint/glass.ts";
import type { CoverLook, WordLook } from "./paint/looks.ts";
import type { Secrets } from "./secrets.ts";
import type { Known, Travel } from "./travel.ts";
import type { Veil } from "./veil.ts";

/** Pixels between everything that is laid out and the first row of the line. */
export const ABOVE_LINE = 10;

export interface Point {
  x: number;
  y: number;
}
/** A cover that lies there. */
export interface Hit extends Point {
  game: number;
  w: number;
  turn?: number;
  /** Which words it would give away (`secrets.ts`), or 0. */
  secret?: number;
}
/** What everything on the planet of words shares: the painter, the words with their games, and the window. */
export interface Play {
  book: Book;
  glass: Glass;
  moments: Moments;
  secrets: Secrets;
  veil: Veil;
  hints: Hints;
  /** All arrows of a picture. */
  arrow: Arrow;
  wide: number;
  /** How much of the window is free above the line. Everything is laid out in it. */
  tall: number;
  /** All of the window. What is below the line still goes on. */
  deep: number;
  /** From here on the line covers it. A sentence of two rows reaches higher than `tall`, and nothing is laid out anew for that. */
  free: number;
  /** How far the line reaches up over its first row. It follows softly, so what makes room for a second row doesn't jump. */
  over: number;
  isPhone: boolean;
  calm: boolean;
  /** A cover that gives something away can be seen in this picture. */
  hasSecret: boolean;
  /** Where a mouse is, or null for a finger. */
  pointer: Point | null;
  /** The cover that has come closer, as it is drawn and not where it hangs. */
  near: Hit | null;
  /** Without movement: the next picture fades in instead of flying there. */
  blink(): void;
  /** As `glass.put`, and also remembers where the cover lies. */
  put(game: number, x: number, y: number, w: number, look?: CoverLook): void;
  /** As `glass.say`, for a name that goes along then. */
  say(known: Known, text: string, at: Point & { size: number }, look: WordLook): void;
  /** How everything comes from its place before a change to the one that it has now. */
  travel: Travel;
  /** How everything goes between a game's page and the wall below it. */
  landing: Landing;
  /** Remembers where a name stands, while somebody asks for that. */
  label(name: Label): void;
  /** The cover that lies on top there. */
  hit(at: Point): Hit | null;
  /** Where the near one hangs, when that place is on it. It is larger than its place, and lies over its neighbors and the ground. */
  raised(at: Point): Hit | null;
}

export const clamp = (value: number, from: number, to: number): number => Math.min(to, Math.max(from, value));
/** 0 before `from`, 1 after `to`, and softly between them. */
export const smooth = (from: number, to: number, at: number): number => {
  const t = clamp((at - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** How far a line that begins there reaches up over its first row. */
export const overFirstRow = ({ tall, free }: Pick<Play, "tall" | "free">): number => Math.max(0, tall + ABOVE_LINE - free);
