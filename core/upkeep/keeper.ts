import { setTimeout as sleep } from "node:timers/promises";
import { connect, type Database, isPassing } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { HOUR, MINUTE } from "./schedule.ts";

/** How often a keeper looks whether the next version is waiting for its turn. */
const LOOKS_EVERY = 1_000;
/** Longer than a step takes to end, or to be killed, and a backup after that. */
const WAITS_AT_MOST = 5 * MINUTE;
/** After a backup that couldn't be made, nobody is let in for so long. The next version has given up by then. */
const DEAF_FOR = 2 * WAITS_AT_MOST;

export interface Keeping {
  url: string;
  /** Does what is due, once. Told to stop, it ends at the next safe point. */
  upkeep: (signal: AbortSignal) => Promise<void>;
  /** Makes a backup before the next version changes the tables. Only the version that runs is sure to know them as they are. */
  backUp: () => Promise<boolean>;
  /** Brings the database up to date. It hears whether the version before has made a backup, and fails when it may not go on. */
  begin: (hasBackup: boolean) => Promise<void>;
  /** From now on this version counts, and the one before can go. */
  ready: () => void;
  signal: AbortSignal;
  log: (message: string) => void;
}

/**
 * Keeps the catalog of a server fresh, every hour, as the only one who does.
 * While a new version starts, the old one still runs. So the new one waits in
 * line, and the old one ends its work, makes a backup and lets it in. When the
 * new one fails or is taken away, the old one goes on. When somebody has put
 * another database in the place of this one, it begins again from the start.
 */
export async function keepFresh({ url, upkeep, backUp, begin, ready, signal, log }: Keeping): Promise<void> {
  const sql = connect(url, { max: 1, forGood: true });
  try {
    await waitForTurn(sql, signal, log);
    let deafUntil = 0;
    while (!signal.aborted) {
      await begin(await isHandedOver(sql));
      ready();
      let isIn = true;
      while (isIn && !signal.aborted) {
        const stop = new AbortController();
        const work = everyHour(upkeep, stop.signal);
        const why = await untilWanted(sql, signal, () => performance.now() < deafUntil);
        stop.abort();
        await work;
        if (signal.aborted) return;
        isIn = why === "wanted" && !(await handOver(sql, backUp, log));
        if (isIn) deafUntil = performance.now() + DEAF_FOR;
      }
      await untilFree(sql, signal);
      if (!signal.aborted) log("This version goes on.");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** False when there is no backup. Then the next version isn't let in, and gives up. */
async function handOver(sql: Database, backUp: () => Promise<boolean>, log: (message: string) => void): Promise<boolean> {
  log("A new version is waiting. Making a backup for it ...");
  if (!(await backUp())) {
    log("There is no backup, so the new version isn't let in.");
    return false;
  }
  // For everybody in line, because the first of them can fail. It never waits: a container that nobody took away can hold any lock.
  await whileItLasts(sql`
    select pg_try_advisory_lock(${LOCK.handedOver}, pid) from pg_locks
    where locktype = 'advisory' and classid = 0 and objid = ${LOCK.keeper} and not granted and database = (select oid from pg_database where datname = current_database())`);
  await whileItLasts(sql`select pg_advisory_unlock(${LOCK.keeper})`);
  log("The new version takes over.");
  return true;
}

async function everyHour(work: (signal: AbortSignal) => Promise<void>, signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    await work(signal);
    await rest(HOUR, signal);
  }
}

/** In line, so that the one before notices. */
async function waitForTurn(sql: Database, signal: AbortSignal, log: (message: string) => void): Promise<void> {
  for (let isFirst = true; !signal.aborted; isFirst = false) {
    try {
      await sql.unsafe(`set lock_timeout = ${WAITS_AT_MOST}`);
      const turn = sql`select pg_advisory_lock(${LOCK.keeper})`;
      const { promise, resolve } = Promise.withResolvers<void>();
      if (signal.aborted) return;
      const onStop = () => resolve();
      signal.addEventListener("abort", onStop, { once: true });
      try {
        await Promise.race([turn, promise]);
      } finally {
        signal.removeEventListener("abort", onStop);
      }
      if (!signal.aborted) await sql`set lock_timeout = 0`;
      return;
    } catch (error) {
      if ((error as { code?: string }).code === "55P03") throw new Error("The version before doesn't let this one in. Its log says why.", { cause: error });
      if (!isPassing(error)) throw error;
      // After a restart of the server the database takes a moment longer.
      if (isFirst) log("The database isn't there yet. Waiting for it.");
      await rest(LOOKS_EVERY, signal);
    }
  }
}

/** Who has the place, and who waits for it. */
const inLine = (sql: Database) => sql<{ granted: boolean; mine: boolean }[]>`
  select granted, pid = pg_backend_pid() as mine from pg_locks
  where locktype = 'advisory' and classid = 0 and objid = ${LOCK.keeper} and database = (select oid from pg_database where datname = current_database())`;

/** Whether somebody has made a backup for this very connection. */
async function isHandedOver(sql: Database): Promise<boolean> {
  const [row] = await sql<[{ is: boolean }]>`
    select exists (select from pg_locks where locktype = 'advisory' and classid = ${LOCK.handedOver} and objid = pg_backend_pid() and objsubid = 2 and granted
      and database = (select oid from pg_database where datname = current_database())) as is`;
  return row.is;
}

/** Until somebody waits in line, or until this one has lost its place. That happens when the database starts again, or when another one is there instead, which can lack a migration. */
async function untilWanted(sql: Database, signal: AbortSignal, isDeaf: () => boolean): Promise<"wanted" | "lost"> {
  for (;;) {
    await rest(LOOKS_EVERY, signal);
    if (signal.aborted) return "lost";
    const there = await whileItLasts(inLine(sql));
    if (!there) continue;
    if (!there.some(({ mine, granted }) => mine && granted)) return "lost";
    if (!isDeaf() && there.some(({ granted }) => !granted)) return "wanted";
  }
}

async function untilFree(sql: Database, signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    if (await isTaken(sql)) {
      await whileItLasts(sql`select pg_advisory_unlock(classid::int, objid::int) from pg_locks where locktype = 'advisory' and classid = ${LOCK.handedOver} and pid = pg_backend_pid()`);
      return;
    }
    await rest(LOOKS_EVERY, signal);
  }
}

/** Takes the place when it is free. It never waits for it, because then the new version would let the old one in again. */
const isTaken = async (sql: Database) => (await whileItLasts(sql<{ taken: boolean }[]>`select pg_try_advisory_lock(${LOCK.keeper}) as taken`))?.[0]?.taken ?? false;

/** While another database is put in the place of this one, there is none for a moment, or it lets nobody in. */
const CHANGING = new Set(["3D000", "55000"]);

/** Null while the database is away, or while another one is put in its place. */
async function whileItLasts<T>(answer: Promise<T>): Promise<T | null> {
  try {
    return await answer;
  } catch (error) {
    if (isPassing(error) || CHANGING.has((error as { code?: string }).code ?? "")) return null;
    throw error;
  }
}

async function rest(milliseconds: number, signal: AbortSignal): Promise<void> {
  try {
    await sleep(milliseconds, undefined, { signal });
  } catch (error) {
    if (!signal.aborted) throw error;
  }
}
