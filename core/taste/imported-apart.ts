import type { Imported } from "./imported.ts";

// In a file of its own, because the browser needs it only seldom.

/** What came with an import and isn't in a list. */
export function importsBeyond(list: Imported[], games: Imported[]): Imported[] {
  const known = new Map(list.map(([id, minutes, at]) => [id, `${minutes} ${at}`]));
  return games.filter(([id, minutes, at]) => known.get(id) !== `${minutes} ${at}`);
}
/** Whether nothing is there that somebody can't have known. */
export function isSeen(seen: Imported[], games: Imported[]): boolean {
  const all = new Set(seen.map(String));
  return games.every((game) => all.has(String(game)));
}
export const hasImports = (list: Imported[], games: Imported[]) => importsBeyond(list, games).length === 0;
export const sameImports = (one: Imported[], other: Imported[]) => one.length === other.length && hasImports(one, other);
