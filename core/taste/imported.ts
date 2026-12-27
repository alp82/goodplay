import { isRevision } from "./changes.ts";
import { isId, isRecord } from "./verdicts.ts";

/** One snapshot, separate from the form that teaches a taste. These are
 * catalog numbers, never Steam app numbers. Time played is exact to a minute. */
export type Imported = [game: number, minutes: number, brought: number];
export interface SteamList {
  revision: number;
  games: Imported[];
}
export interface SteamAnswer extends SteamList {
  problem?: SteamProblem;
}
/** Why the games of a question weren't taken. What the account has is unchanged then. */
export type SteamProblem = "off" | "full" | "changed";
export interface SteamQuestion {
  merge?: boolean;
  revision: number;
  /** Missing for a read, empty for an explicit removal. */
  games?: Imported[];
}
export const MOST_IMPORTED = 50_000;
export const NO_STEAM: SteamList = { revision: 0, games: [] };

export function readSteamList(from: unknown): SteamList | null {
  if (!isRecord(from) || !isRevision(from.revision) || !Array.isArray(from.games) || from.games.length > MOST_IMPORTED || !from.games.every(isImported)) return null;
  const { revision, games } = from;
  return new Set(games.map(([id]) => id)).size === games.length ? { revision, games: byTime(games) } : null;
}

const isUpTo = (most: number, value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= most;
const isImported = (entry: unknown): entry is Imported =>
  Array.isArray(entry) && entry.length === 3 && isId(entry[0]) && isUpTo(MOST_IMPORTED * 0xffff_ffff, entry[1]) && isUpTo(8.64e15, entry[2]);

const byTime = (games: Imported[]) => games.sort((a, b) => b[1] - a[1]);

/** Of two entries about one game the later import counts. */
export function uniteSteam(first: Imported[], second: Imported[]): Imported[] {
  const games = new Map<number, Imported>();
  for (const entry of [...first, ...second]) {
    const before = games.get(entry[0]);
    if (!before || entry[2] > before[2]) games.set(entry[0], entry);
  }
  return byTime([...games.values()]);
}

/** Two accounts that become one have the games of both, or stay as they are. */
export function combineSteam(first: Imported[], second: Imported[]): Imported[] {
  const games = uniteSteam(first, second);
  if (games.length > MOST_IMPORTED) throw new SteamOverflow("Too many Steam games");
  return games;
}

export class SteamOverflow extends Error {
  override name = "SteamOverflow";
}
/** By its name, because both languages have a build of their own and share what answers. */
export const isOverflow = (error: unknown): boolean => error instanceof Error && error.name === "SteamOverflow";
