/** A cover beside the one that was opened. Everything is measured in widths of that one, from its middle. */
export interface Beside {
  /** The picture's id. */
  image: string;
  x: number;
  y: number;
  w: number;
  /** How much more it leans, as an angle. */
  turn?: number;
}
/** Where somebody opened a game. It is kept with the page's own entry in the history of the tab: it survives a reload, and no server hears of it. */
export interface From {
  /** That page's entry in the history, as `keyOf` names it. */
  at: string;
  /** Its address, for whoever opens it in another tab. */
  path: string;
  /** What that place calls itself. "" is all of the planet, where only the part that the game hangs in has a name. */
  name: string;
  /** The list there that the cover hangs in, because a game can hang in two. */
  list: string;
  beside: Beside[];
}

/** Reads it back. The browser keeps whatever an older version of the site wrote there. */
export function fromOf(state: unknown): From | null {
  const from = (state as { from?: Partial<From> } | null)?.from;
  return from && typeof from.at === "string" && typeof from.path === "string" && typeof from.name === "string" && Array.isArray(from.beside) ? (from as From) : null;
}

/** Whether that place is the planet of all games, with everything on it. The game's page shows a piece of the same one. */
export const isWhole = (from: From | null): boolean => from?.name === "";

/** Marks a way from a game's page to the place where that game hangs. */
export const HOME = { home: true };
export const isHome = (state: unknown): boolean => (state as Partial<typeof HOME> | null)?.home === true;
