import type { Database } from "./client.ts";

/** Advisory locks, so that work of one kind never runs twice on a database at the same time. */
export const LOCK = {
  migration: 471_100,
  import: 471_101,
  /** Held while scores and the catalog are written, by a rebuild as well as by a Steam run. */
  calculation: 471_102,
  steam: 471_103,
  wikidata: 471_104,
  /** Held for the moment in which a writer takes games or hands them in. */
  fingerprints: 471_105,
  /** Held by the program that keeps the writers going. */
  writers: 471_106,
  /** Held by the program that keeps the catalog fresh, from its first step to its last. */
  upkeep: 471_107,
  wikipedia: 471_111,
  /** Held on a server by the container that keeps the catalog, for as long as it runs. The next version waits for it. */
  keeper: 471_112,
  /** Held together with the number of the waiting connection, by the one that has made a backup for it. */
  handedOver: 471_113,
  /** Held while the planet gets its games, so that no two of them take the same place. */
  planet: 471_114,
  computer: 471_115,
  videos: 471_116,
} as const;

/** Somebody else is at work. Nothing is wrong, and later it works. */
export class LockTaken extends Error {}

/** Holds a lock for as long as the work takes, and fails at once when someone else has it. */
export async function withLock<T>(
  sql: Database,
  lock: number,
  whenTaken: string,
  work: () => Promise<T>,
): Promise<T> {
  // An advisory lock belongs to its connection, so that one is kept aside.
  const connection = await sql.reserve();
  try {
    const [row] = await connection<{ held: boolean }[]>`select pg_try_advisory_lock(${lock}) as held`;
    if (!row?.held) throw new LockTaken(whenTaken);
    try {
      return await work();
    } finally {
      await connection`select pg_advisory_unlock(${lock})`;
    }
  } finally {
    connection.release();
  }
}
