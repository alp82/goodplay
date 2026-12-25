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
/** A page that is there. The game's page has one of its own for every game, and all others share one, because the planet of words has an address for each word. */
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

const lies = (id: number, { key, path, from }: Stop, { leftFor = null, comes = false }: Partial<Pick<Lying, "leftFor" | "comes">> = {}): Lying => ({ id, key, path, from, leftFor, comes });
export const firstPile = (stop: Stop): Pile => ({ now: lies(0, stop), below: null, leaves: null, heard: stop.key, count: 1 });

/** What lies there after the router went somewhere. `keeps`: this device has room for a second page. */
export function goTo(pile: Pile, stop: Stop, keeps: boolean): Pile {
  if (stop.key === pile.heard) return pile;
  const next = { ...(turnTo(pile, stop.key) ?? pile), heard: stop.key };
  const { now } = next;
  if (stop.key === now.key) return next;
  const [wasGame, isGamesPage] = [isGame(now.path), isGame(stop.path)];
  // Another side, a jump on the page, or another word on the same planet. What the browser writes knows nothing of where somebody came from.
  if (wasGame || isGamesPage ? now.path === stop.path : true) return { ...next, now: { ...now, key: stop.key, path: stop.path, from: stop.from ?? (wasGame ? now.from : null) } };
  const isHome = wasGame && (stop.isHome || now.from?.at === stop.key);
  const opens = stop.from?.at === now.key || now.leftFor === stop.key;
  const stays = opens && keeps;
  return { now: lies(pile.count, stop, { leftFor: isHome ? now.key : null, comes: stays && stop.isNew }), below: stays ? now : null, leaves: isHome && !opens ? now : null, heard: stop.key, count: pile.count + 1 };
}

/** Whether a page that is still there lies at that entry. It can be shown at once. */
export function turnTo(pile: Pile, key: string): Pile | null {
  const { now, below, leaves } = pile;
  if (now.key === key) return null;
  if (below?.key === key) return { ...pile, now: below, below: null, leaves: now };
  if (leaves?.key === key) return { ...pile, now: leaves, below: now, leaves: null };
  return null;
}
