import type { From } from "./from.ts";

/** Where the router stands. */
export interface Stop {
  /** The entry in the history of this tab, together with its address: whatever the browser itself has put there shares one name. */
  key: string;
  path: string;
  from: From | null;
  /** Somebody leaves a game's page for the place where that game hangs. */
  isHome: boolean;
  /** Somebody goes on, and not back or forward. */
  isNew: boolean;
}
/** A page that is there. */
export interface Lying {
  id: number;
  key: string;
  path: string;
  from: From | null;
  /** The game's page that led home to this one. The browser's own way back leads there again. */
  leftFor: string | null;
  /** It opens above another one, at its top. */
  comes: boolean;
}
/** Which pages are there: the one that somebody is on, the place below it, and a game's page on its way out. */
export interface Pile {
  now: Lying;
  below: Lying | null;
  leaves: Lying | null;
  /** Where the router was at last. It hears of a way back only when the server has answered, and the page is there before that. */
  heard: string;
  /** How many there have been. */
  count: number;
}

export const keyOf = (key: string, path: string): string => `${key} ${path}`;
export const isGame = (path: string): boolean => path.startsWith("/game/");

export const lies = (id: number, { key, path, from }: Stop, { leftFor = null, comes = false }: Partial<Pick<Lying, "leftFor" | "comes">> = {}): Lying => ({ id, key, path, from, leftFor, comes });
export const firstPile = (stop: Stop): Pile => ({ now: lies(0, stop), below: null, leaves: null, heard: stop.key, count: 1 });

/** The game's page has one of its own for every game, and all others share one, because the planet of words has an address for each word. */
export const isSame = (now: Lying, stop: Stop): boolean => now.path === stop.path || !(isGame(now.path) || isGame(stop.path));
/** The same page at another address. What the browser writes there knows nothing of where somebody came from. */
export const goesOn = (now: Lying, { key, path, from }: Stop): Lying => ({ ...now, key, path, from: from ?? (isGame(now.path) ? now.from : null) });

/** What lies there as long as no page can wait below another one: the next takes its place. */
export function replaced(pile: Pile, stop: Stop): Pile {
  if (stop.key === pile.heard) return pile;
  const [isOld, heard] = [isSame(pile.now, stop), stop.key];
  return isOld ? { ...pile, now: goesOn(pile.now, stop), heard } : { ...pile, now: lies(pile.count, stop), heard, count: pile.count + 1 };
}
