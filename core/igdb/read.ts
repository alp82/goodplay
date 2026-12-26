import type { Database, Transaction } from "../db/client.ts";
import { count, Doubt } from "../doubt.ts";
import { type IgdbClient, IGDB_PAGE_SIZE, IgdbOverloadError } from "./client.ts";
import { GAME_FIELDS, type IgdbGame } from "./shapes.ts";
import type { Origin } from "./store.ts";

/** Windows fetched ahead of the one being stored. Matches IGDB's limit of open requests. */
export const FETCH_AHEAD = 8;
const SMALLEST_WINDOW = 25;

export interface ImportOptions {
  sql: Database;
  client: IgdbClient;
  origin: Origin;
  /** Stops after the page being stored. The next run goes on from there. */
  signal?: AbortSignal;
  log?: (message: string) => void;
  now?: () => Date;
  /** A person has looked at the numbers and says that they are right, so nothing is doubted. */
  trust?: boolean;
}

/** An import that is being done, with what it has counted so far. */
export type Job = Required<Omit<ImportOptions, "signal">> & {
  signal: AbortSignal | undefined;
  importId: number;
  stored: number;
  gone: number;
  inconsistentRatings: Set<number>;
};

interface Progress {
  nextId: number;
  lastId: number | null;
  done: boolean;
}

async function readProgress(job: Job, step: string): Promise<Progress | null> {
  const [row] = await job.sql<{ next_id: number; last_id: number | null; done: boolean }[]>`
    select next_id, last_id, done from import_progress where import_id = ${job.importId} and step = ${step}`;
  return row ? { nextId: row.next_id, lastId: row.last_id, done: row.done } : null;
}

/** Saved in the same transaction as the rows, so a killed import neither loses nor skips a page. */
async function saveProgress(
  tx: Transaction,
  job: Job,
  step: string,
  progress: Progress & { rows: number },
): Promise<void> {
  await tx`
    insert into import_progress (import_id, step, next_id, last_id, stored_rows, done)
    values (${job.importId}, ${step}, ${progress.nextId}, ${progress.lastId}, ${progress.rows}, ${progress.done})
    on conflict (import_id, step) do update set
      next_id = excluded.next_id, last_id = excluded.last_id, done = excluded.done,
      stored_rows = import_progress.stored_rows + excluded.stored_rows`;
}

export interface Window {
  from: number;
  to: number;
}

interface Read<T> {
  step: string;
  endpoint: string;
  fields: string;
  /** A roll call includes our last game even when IGDB no longer lists it. */
  through?: number;
  /** Called for an empty window too, because that also says something. */
  store: (tx: Transaction, rows: T[], window: Window) => Promise<void>;
}

/**
 * Reads an endpoint in windows of 500 ids. A window can't hold more rows than
 * one answer may have, and it doesn't depend on the one before, so several are
 * fetched at once while the pages are stored in order.
 */
export async function readWindows<T extends { id: number }>(job: Job, read: Read<T>): Promise<void> {
  const saved = await readProgress(job, read.step);
  if (saved?.done || job.signal?.aborted) return;
  const lastId = saved?.lastId ?? Math.max(read.through ?? -1, (await job.client.highestId(read.endpoint)) ?? -1);
  let nextId = saved?.nextId ?? 0;
  if (nextId > 0) job.log(`${read.step}: going on from id ${nextId} of ${lastId}.`);

  const ahead: { from: number; end: number; rows: Promise<T[]> }[] = [];
  let fetchFrom = nextId;
  const fetchMore = () => {
    while (ahead.length < FETCH_AHEAD && fetchFrom <= lastId && !job.signal?.aborted) {
      const end = fetchFrom + IGDB_PAGE_SIZE;
      const rows = fetchWindow<T>(job, read, fetchFrom, end);
      // Reported when its turn comes. Until then it must not count as unhandled.
      rows.catch(() => {});
      ahead.push({ from: fetchFrom, end, rows });
      fetchFrom = end;
    }
  };

  let stored = 0;
  const report = progressLog(job, read.step);
  if (lastId < 0) {
    await job.sql.begin((tx) => saveProgress(tx, job, read.step, { nextId: 0, lastId, rows: 0, done: true }));
  }
  for (fetchMore(); !job.signal?.aborted; fetchMore()) {
    const next = ahead.shift();
    if (!next) break;
    const { from, end } = next;
    const rows = await next.rows;
    const done = end > lastId;
    await job.sql.begin(async (tx) => {
      await read.store(tx, rows, { from, to: end });
      await saveProgress(tx, job, read.step, { nextId: end, lastId, rows: rows.length, done });
    });
    nextId = end;
    stored += rows.length;
    report(stored, `id ${Math.min(end, lastId)} of ${lastId}`, done);
  }
}

/** Asks for one window, and for its halves when IGDB can't answer it in one go. */
export async function fetchWindow<T extends { id: number }>(
  job: Pick<Job, "client" | "log">,
  read: Omit<Read<T>, "store">,
  from: number,
  to: number,
): Promise<T[]> {
  try {
    const rows = await job.client.query<T>(
      read.endpoint,
      `fields ${read.fields}; where id >= ${from} & id < ${to}; sort id asc; limit ${IGDB_PAGE_SIZE};`,
    );
    if (rows.some((row) => row.id < from || row.id >= to)) {
      throw new Error(`IGDB ${read.endpoint} sent rows outside ids ${from} to ${to}.`);
    }
    return rows;
  } catch (error) {
    if (!(error instanceof IgdbOverloadError) || to - from <= SMALLEST_WINDOW) throw error;
    const middle = Math.floor((from + to) / 2);
    job.log(`${read.step}: ids ${from} to ${to} are too much at once, asking for halves.`);
    return [...(await fetchWindow(job, read, from, middle)), ...(await fetchWindow(job, read, middle, to))];
  }
}

/** Reads the rows that changed since a moment, a page at a time in id order. */
export async function readChanges<T extends { id: number }>(
  job: Job,
  read: Omit<Read<T>, "store"> & {
    since: number;
    /** Asks IGDB for more. This happens before the transaction, which would hold its locks for as long as IGDB takes. */
    prepare?: (rows: T[]) => Promise<void>;
    store: (tx: Transaction, rows: T[]) => Promise<void>;
  },
): Promise<void> {
  const saved = await readProgress(job, read.step);
  let nextId = saved?.nextId ?? 0;
  let done = saved?.done ?? false;
  let stored = 0;
  const report = progressLog(job, read.step);
  let limit = IGDB_PAGE_SIZE;
  let retried = false;
  while (!done && !job.signal?.aborted) {
    let rows: T[];
    try {
      rows = await job.client.query<T>(
        read.endpoint,
        `fields ${read.fields}; where updated_at >= ${read.since} & id >= ${nextId}; sort id asc; limit ${limit};`,
      );
    } catch (error) {
      if (!(error instanceof IgdbOverloadError) || limit <= SMALLEST_WINDOW) throw error;
      limit = Math.ceil(limit / 2);
      job.log(`${read.step}: that is too much at once, asking for ${limit} rows at a time.`);
      continue;
    }
    if (rows.some(({ id }, index) => !Number.isSafeInteger(id) || id < nextId || (index > 0 && id <= rows[index - 1]!.id))) {
      const problem = `IGDB ${read.endpoint} sent changes out of order from id ${nextId}.`;
      if (retried) throw new Error(problem);
      job.log(`${problem} Asking for that page again.`);
      retried = true;
      continue;
    }
    retried = false;
    done = rows.length < limit;
    const last = rows.at(-1);
    if (last) nextId = last.id + 1;
    if (rows.length > 0) await read.prepare?.(rows);
    await job.sql.begin(async (tx) => {
      if (rows.length > 0) await read.store(tx, rows);
      await saveProgress(tx, job, read.step, { nextId, lastId: null, rows: rows.length, done });
    });
    stored += rows.length;
    report(stored, `changed rows up to id ${nextId - 1}`, done);
  }
}

/** Games by their ids. Those that IGDB doesn't have are missing in the answer. */
export async function fetchGames(job: Job, ids: number[], control?: number): Promise<IgdbGame[]> {
  if (ids.length === 0) return [];
  const asked = control === undefined ? ids : [...ids, control];
  const halves = async () => {
    const middle = Math.ceil(ids.length / 2);
    const first = await fetchGames(job, ids.slice(0, middle), control);
    const second = await fetchGames(job, ids.slice(middle), control);
    // Both halves checked the same game. Store it only once.
    return [...first, ...second.filter((game) => game.id !== control)];
  };
  if (asked.length > IGDB_PAGE_SIZE) return halves();
  try {
    const games = await job.client.query<IgdbGame>(
      "games",
      `fields ${GAME_FIELDS}; where id = (${asked.join(",")}); limit ${IGDB_PAGE_SIZE};`,
    );
    if (control !== undefined && !job.trust && !games.some((game) => game.id === control)) {
      throw new Doubt(`IGDB sent ${count(games.length)} of ${count(asked.length)} games, and none of those that it knew a moment ago. None is hidden.`);
    }
    return games;
  } catch (error) {
    if (!(error instanceof IgdbOverloadError) || asked.length <= SMALLEST_WINDOW) throw error;
    return halves();
  }
}

export function progressLog(job: Pick<Job, "log">, step: string): (rows: number, position: string, done: boolean) => void {
  let last = 0;
  return (rows, position, done) => {
    if (!done && performance.now() - last < 5000) return;
    last = performance.now();
    job.log(`${step}: ${rows} rows, ${position}${done ? ", done" : ""}`);
  };
}
