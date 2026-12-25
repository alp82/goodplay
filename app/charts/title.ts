import type { Place } from "../word-planet/groups.ts";

/** A word that somebody has chosen, as a page shows it. */
export interface ChosenWord {
  slug: string;
  /** What a fingerprint calls it. */
  address: string;
  text: string;
  area: Place;
}
/** A part of a title. One that says a chosen word takes it back when it is pressed. */
export interface Part {
  text: string;
  word?: ChosenWord;
}

export const plain = (parts: Part[]): string => parts.map(({ text }) => text).join("");
