import type { Database, Queryable } from "../db/client.ts";
import { type Fault, findFaults } from "./faults.ts";
import { type Miss, missingGames } from "./games.ts";
import { LIMITS } from "./limits.ts";
import { readFamousGames, readSearches } from "./lists.ts";
import { failingSearches } from "./searches.ts";
import { findWallFaults, readWalls } from "./walls.ts";

/** One thing the audit counts, beside what it was last time and what it may be. Fewer is always better. */
export interface Line {
  key: string;
  says: string;
  count: number;
  /** Out of how many, where that is known. */
  of: number | null;
  before: number | null;
  most: number;
  examples: Miss[];
}

export interface Audit {
  lines: Line[];
  /** When the run was that this one is compared with. */
  comparedWith: Date | null;
}

/** Counts everything, and compares it with the last run that was kept. */
export async function runAudit(sql: Database, today = new Date()): Promise<Audit> {
  const [games, searches] = [readFamousGames(), readSearches()];
  const [missing, faults, walls] = await Promise.all([missingGames(sql, games), findFaults(sql), readWalls(sql, today)]);
  // The searches take the longest and want the server for themselves.
  const failing = await failingSearches(sql, searches);
  const onWalls = await findWallFaults(sql, walls);
  const [last] = await sql<{ ran_at: Date; counts: Record<string, number> }[]>`select ran_at, counts from audits order by id desc limit 1`;
  const hung = walls.reduce((sum, wall) => sum + wall.games.length, 0);
  const found: (Fault & { of: number | null })[] = [
    { key: "games", count: missing.length, examples: missing, of: games.length },
    { key: "searches", count: failing.length, examples: failing, of: searches.length },
    ...faults.map((fault) => ({ ...fault, of: null })),
    ...onWalls.map((fault) => ({ ...fault, of: hung })),
  ];
  const counted = new Map(found.map((one) => [one.key, one]));
  return {
    comparedWith: last?.ran_at ?? null,
    lines: Object.entries(LIMITS).map(([key, { says, most }]) => {
      const one = counted.get(key);
      if (!one) throw new Error(`Nothing counts "${key}".`);
      return { ...one, says, most, before: last?.counts[key] ?? null };
    }),
  };
}

export const isOverLimit = ({ count, most }: Line): boolean => count > most;
export const gotWorse = ({ count, before }: Line): boolean => before !== null && count > before;

export async function keepAudit(sql: Database, { lines }: Audit, at: Date): Promise<void> {
  await sql`insert into audits (ran_at, counts) values (${at}, ${sql.json(Object.fromEntries(lines.map(({ key, count }) => [key, count])))})`;
}

/** What the last audit found too many of, by the limits as they are now. It counts nothing anew, so a monitor can ask often. */
export async function lastOverLimit(sql: Queryable): Promise<(Pick<Line, "says" | "count" | "most"> & { isBroken: boolean })[]> {
  const [last] = await sql<{ counts: Record<string, number> }[]>`select counts from audits order by id desc limit 1`;
  return Object.entries(LIMITS).map(([key, { says, most, broken = Infinity }]) => {
    const count = last?.counts[key] ?? 0;
    return { says, count, most, isBroken: count > broken };
  }).filter(({ count, most }) => count > most);
}
