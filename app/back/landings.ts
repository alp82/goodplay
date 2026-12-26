import type { Rect } from "./rect.ts";

/** Where something is in the window, by its middle. */
export interface Middle {
  x: number;
  y: number;
  size: number;
  turn: number;
}
/** A game's page, as the wall sees it that it was opened from. */
export interface Seen {
  /** Where the page has its cover. */
  page: Rect;
  /** Whether that cover hangs on the wall. A game that somebody has found by its name may hang anywhere. */
  isOwn: boolean;
  /** How much of the covers beside it is seen on the page, by how many covers they are away. */
  light: (away: number) => number;
  /** Nothing of the wall can be seen, because the page lies above all of it. */
  isHidden: boolean;
  /** Follows the cover, for whoever holds a picture above it. */
  onCover?: (at: Middle) => void;
}
/** A wall that takes the cover of a page to its own place, with everything that hangs around it. */
export interface Lands {
  /** Somebody stands so near before it that the way can lead there. */
  readonly isNear: boolean;
  /** From the page to the wall, or back. True once everything has come to rest, and false when somebody has turned round before that. */
  goes(to: "wall" | "page", seen: Seen): Promise<boolean>;
  /** The page is there. Below it the wall turns to where the cover will come down, and gets the covers that will be seen then. */
  waits(seen: Pick<Seen, "page" | "isOwn">): void;
}

/** The wall of each planet that is there, by the element that it stands in. */
export const landings = new WeakMap<Element, Lands>();
