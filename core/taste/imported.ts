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
  problem?: SteamProblem;
}
/** Why the games of a question weren't taken. What the account has is unchanged then. */
export type SteamProblem = "off" | "full" | "changed";
export interface SteamQuestion {
  write?: string;
  merge?: boolean;
  revision: number;
  /** Missing for a read, empty for an explicit removal. */
  games?: Imported[];
}
export const MOST_IMPORTED = 50_000;
export const NO_STEAM: SteamList = { revision: 0, games: [] };

export function readSteamList(from: unknown, most = MOST_IMPORTED): SteamList | null {
  if (!isRecord(from) || !isWithin(from.revision, 0, 2 ** 31 - 1) || !Array.isArray(from.games) || from.games.length > most || !from.games.every(isImported)) return null;
  const { revision, games } = from;
  return new Set(games.map(([id]) => id)).size === games.length ? { revision, games: byTime(games) } : null;
}

const isWithin = (value: unknown, least: number, most: number): value is number => Number.isSafeInteger(value) && (value as number) >= least && (value as number) <= most;
const isImported = (entry: unknown): entry is Imported =>
  Array.isArray(entry) && entry.length === 3 && isId(entry[0]) && isWithin(entry[1], 1, MOST_IMPORTED * 0xffff_ffff) && isWithin(entry[2], 1, 8.64e15);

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

export class SteamOverflow extends Error {}
