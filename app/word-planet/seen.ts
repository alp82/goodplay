import { useSyncExternalStore } from "react";
import { isSpoiler } from "./spoilers.ts";

/** A game by the number of its cover on the planet, or by its number in the catalog. Whoever knows both says both. */
export type Named = number | `game ${number}`;
/** What somebody has seen of the covers that give a story away: all or none, and of each word those that are the other way round. */
export interface Seen {
  readonly isAll: boolean;
  readonly but: ReadonlyMap<string, ReadonlySet<Named>>;
}
const KEPT = "goodplay-feel-seen";
const NOTHING: Seen = { isAll: false, but: new Map() };

function read(): Seen {
  try {
    const { isAll, but } = JSON.parse(sessionStorage.getItem(KEPT) ?? "") as { isAll: boolean; but: [string, Named[]][] };
    return { isAll, but: new Map(but.map(([word, games]) => [word, new Set(games)])) };
  } catch {
    // Then all of them are hidden.
    return NOTHING;
  }
}

let now: Seen | null = null;
const listeners = new Set<() => void>();
/** Planet and list share it, and it stays so for this visit. */
export const seenNow = (): Seen => (now ??= read());

function keep(next: Seen): void {
  now = next;
  const but = [...next.but].map(([word, games]) => [word, [...games]]);
  try {
    sessionStorage.setItem(KEPT, JSON.stringify({ isAll: next.isAll, but }));
  } catch {
    // Without room it is forgotten with the page.
  }
  for (const hears of listeners) hears();
}
export const seeAll = (isAll: boolean): void => keep({ isAll, but: new Map() });
export function see(words: string[], names: Named[], isSeen: boolean): void {
  const { isAll, but } = seenNow();
  const next = new Map(but);
  for (const word of words) {
    const own = new Set(but.get(word));
    for (const name of names) {
      if (isAll === isSeen) own.delete(name);
      else own.add(name);
    }
    if (own.size > 0) next.set(word, own);
    else next.delete(word);
  }
  keep({ isAll, but: next });
}
/** Whether nothing at all is hidden any more. */
export const isAllOf = ({ isAll, but }: Seen): boolean => isAll && but.size === 0;
/** Under two words that give something away a game stays hidden until both are known. */
export const isShut = ({ isAll, but }: Seen, words: string[], names: Named[]): boolean => words.some((word) => isAll === names.some((name) => but.get(word)?.has(name)));

function listen(hears: () => void): () => void {
  listeners.add(hears);
  return () => void listeners.delete(hears);
}
/** What a list hides above these words, or null where nothing is given away. The server hides all of it. */
export function useVeil(words: string[]): { isAll: boolean; isShut: (game: number) => boolean; lift: (game: number) => void } | null {
  const seen = useSyncExternalStore(listen, seenNow, () => NOTHING);
  const own = words.filter(isSpoiler);
  if (own.length === 0) return null;
  return { isAll: isAllOf(seen), isShut: (game) => isShut(seen, own, [`game ${game}`]), lift: (game) => see(own, [`game ${game}`], true) };
}
