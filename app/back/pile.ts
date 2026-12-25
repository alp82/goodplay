import { goesOn, isGame, isSame, lies, type Pile, type Stop } from "./lying.ts";

/** What lies there after the router went somewhere. `keeps`: this device has room for a second page. */
export function goTo(pile: Pile, stop: Stop, keeps: boolean): Pile {
  if (stop.key === pile.heard) return pile;
  const next = { ...(turnTo(pile, stop.key) ?? pile), heard: stop.key };
  const { now } = next;
  if (stop.key === now.key) return next;
  // Another side, a jump on the page, or another word on the same planet.
  if (isSame(now, stop)) return { ...next, now: goesOn(now, stop) };
  const isHome = isGame(now.path) && (stop.isHome || now.from?.at === stop.key);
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
