import type { View } from "./camera.ts";

/**
 * Where somebody was on the planet, so that going back leads to the same spot.
 * It stays in this tab and is never sent anywhere.
 */
export interface Spot {
  /** What stood behind "?" in the address, because another search looks at another part. */
  search: string;
  view: View;
  /** From which side somebody looked when they found what hangs there. */
  side: { lat: number; lon: number } | null;
  /** The cover that was opened, and where it hung. It flies back there. */
  opened?: Hanging;
}

export interface Hanging {
  image: string;
  left: number;
  top: number;
  width: number;
}

const NAME = "planet";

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
