import type { Point } from "../play.ts";
import type { Word } from "../words.ts";

/** Something round: where it is, and how large. */
export interface Orb extends Point {
  r: number;
}
/** A word that somebody caught. It stays in the sky, whatever one looks at. */
export interface Moon {
  readonly word: Word;
  /** Its place among all words. */
  readonly k: number;
  /** Where it is in the sky, where it would like to be there, and how large it is. */
  x: number;
  y: number;
  r: number;
  wish: Point;
  /** From 0 to 1, how far up it is on its way from where it was caught, or back into the ground, and how fast that changes. */
  up: number;
  speed: number;
  from: Orb;
  isGoing: boolean;
  /** Those that it is one with. */
  with: Set<Moon>;
  /** Somebody pulled it apart, so it doesn't join by itself any more. */
  stays: boolean;
  /** From 0 to 1, how much it is meant. */
  light: number;
  /** Where one sees it now. */
  seen: Orb;
}
/** What is kept of the moons, so that somebody who comes back finds them again. */
export interface KeptMoon {
  word: string;
  /** In parts of the window. */
  x: number;
  with: string[];
  stays: boolean;
}
