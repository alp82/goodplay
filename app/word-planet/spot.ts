import type { Hanging } from "../planet/spot.ts";
import type { Place } from "./begins.ts";

/** Where somebody was on the planet of words, so that going back leads to the same spot. It stays in this tab and is never sent anywhere. */
export interface Spot {
  /** What stood behind "?" in the address. */
  search: string;
  place: Place;
  /** The cover that was opened, and where it hung. It flies back there. */
  opened?: Hanging & { turn: number };
}

const NAME = "feel-planet";

export function readSpot(): Spot | null {
  try {
    return JSON.parse(sessionStorage.getItem(NAME) ?? "null") as Spot | null;
  } catch {
    return null;
  }
}

export function keepSpot(spot: Spot): void {
  try {
    sessionStorage.setItem(NAME, JSON.stringify(spot));
  } catch {
    // A browser that keeps nothing begins at the beginning.
  }
}
