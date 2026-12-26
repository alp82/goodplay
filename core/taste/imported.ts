import { isId, isRecord } from "./verdicts.ts";

/** One snapshot, separate from the form that teaches a taste. These are
 * catalog numbers, never Steam app numbers. Time played is exact to a minute. */
export type Imported = [game: number, minutes: number, brought: number];
export interface SteamList {
  revision: number;
  games: Imported[];
}
export interface SteamAnswer extends SteamList {
  /** Only a committed write echoes its operation. */
  written?: string;
  /** A guest can undo just what this union changed. */
  previous?: Imported[];
  problem?: "full" | "changed";
}
export interface SteamQuestion {
  write?: string;
  merge?: boolean;
  revision: number;
  /** Missing for a read, empty for an explicit removal. */
  games?: Imported[];
}
export const MOST_IMPORTED = 50_000;
export const NO_STEAM: SteamList = { revision: 0, games: [] };

export function readSteamList(from: unknown): SteamList | null {
  if (!isRecord(from) || !Number.isInteger(from.revision) || typeof from.revision !== "number" || from.revision < 0 || from.revision >= 2 ** 31) return null;
  if (!Array.isArray(from.games) || from.games.length > MOST_IMPORTED) return null;
  const seen = new Set<number>();
  const games: Imported[] = [];
  for (const entry of from.games) {
    if (!Array.isArray(entry) || entry.length !== 3) return null;
    const [id, minutes, at] = entry;
    if (!isId(id) || seen.has(id) || !Number.isSafeInteger(minutes) || minutes < 1 || minutes > MOST_IMPORTED * 0xffff_ffff || !Number.isSafeInteger(at) || at < 1 || at > 8.64e15) return null;
    seen.add(id);
    games.push([id, minutes, at]);
  }
  return { revision: from.revision, games: byTime(games) };
}

const byTime = (games: Imported[]) => games.sort((a, b) => b[1] - a[1]);

/** Signing in and joining accounts combine lists. A fresh import replaces
 * one instead, so that a game no longer visible on Steam drops out. */
export function combineSteam(first: Imported[], second: Imported[]): Imported[] {
  const games = new Map<number, Imported>();
  for (const entry of [...first, ...second]) {
    const before = games.get(entry[0]);
    if (!before || entry[2] > before[2]) games.set(entry[0], entry);
  }
  if (games.size > MOST_IMPORTED) throw new SteamOverflow("Too many Steam games");
  return byTime([...games.values()]);
}

export class SteamOverflow extends Error {}
