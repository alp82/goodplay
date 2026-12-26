import { COLUMNS, OPEN, WHEELS } from "./groups.ts";
import type { KeptSky } from "./moons/sky.ts";
import { type Land, type Word, wordAt } from "./words.ts";

/** Where somebody was, so that they find it again. */
export interface Place {
  word: string;
  z: number;
  rolled: number;
  sky: KeptSky;
}
/** Where a planet begins that nobody asked for a word. */
export const START = "feel.calm";

/** What somebody asked for, and where they were before. */
export interface Asked {
  place: Place | null;
  at: Word[];
  group: Land | null;
}
/** With which word the planet begins, by its number among all, and from which height. A phone has the words of a group one step further in. */
export function beginsAt({ place, at, group }: Asked, isPhone: boolean): { word: number; from: number } {
  const word = at[0] ?? wordAt(place?.word ?? START) ?? wordAt(START);
  const begins = { word: word?.at ?? 0 };
  if (at.length > 0 || group) return { ...begins, from: at.length === 1 ? OPEN : group && isPhone ? WHEELS : COLUMNS };
  return { ...begins, from: place?.z ?? 0 };
}

/** The word in the middle of a group. */
export const middleOf = ({ from, to }: Land): number => Math.floor((from + to - 1) / 2);
