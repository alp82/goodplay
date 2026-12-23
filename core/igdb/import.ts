import type { Database, Transaction } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { type IgdbClient, IGDB_PAGE_SIZE, IgdbOverloadError } from "./client.ts";
import { GAME_FIELDS, type IgdbGame, SCENE_FIELDS } from "./shapes.ts";
import { claimOrigin, type Origin, storeGames, storeScenes, storeTerms } from "./store.ts";
import { TERM_ENDPOINTS, type TermEndpoint, termFields } from "./terms.ts";

/** Windows fetched ahead of the one being stored. Matches IGDB's limit of open requests. */
const FETCH_AHEAD = 8;
const SMALLEST_WINDOW = 25;
/** An update looks back this much further than the last import began, for clock differences and late writes. */
const OVERLAP = 60 * 60 * 1000;
/** A full import that would remove more of the catalog than this is more likely broken than right. */
const MAX_REMOVED_SHARE = 0.05;

export interface ImportOptions {
  sql: Database;
  client: IgdbClient;
  origin: Origin;
  /** Stops after the page being stored. The next run goes on from there. */
  signal?: AbortSignal;
  log?: (message: string) => void;
  now?: () => Date;
}

export interface ImportResult {
  importId: number;
  state: "done" | "stopped";
}

type Job = Required<Omit<ImportOptions, "signal">> & { signal: AbortSignal | undefined; importId: number };

/** Reads the whole catalog. Goes on with an unfinished full import unless told to restart. */
export function importAll(options: ImportOptions & { restart?: boolean }): Promise<ImportResult> {
  return runImport("full", options, async (job) => {
    for (const term of TERM_ENDPOINTS) await readTermsWhole(job, term);
    await readWindows<IgdbGame>(job, {
      step: "games",
      endpoint: "games",
      fields: GAME_FIELDS,
      store: (tx, games) => storeGames(tx, games, job.now()),
    });
    if (!job.signal?.aborted) await markRemovedGames(job);
  });
}

/** Reads what changed since the last finished import. */
export function importChanges(options: ImportOptions): Promise<ImportResult> {
  return runImport("update", options, async (job, changedSince) => {
    const since = Math.floor(changedSince!.getTime() / 1000);
    for (const term of TERM_ENDPOINTS) {
      if (term.large) await readChangedTerms(job, term, since);
      else await readTermsWhole(job, term);
    }
    const refreshed = new Set<number>();
    await readChanges<IgdbGame>(job, {
      step: "games",
      endpoint: "games",
      fields: GAME_FIELDS,
      since,
      store: async (tx, games) => {
        await storeGames(tx, games, job.now());
        for (const game of games) refreshed.add(game.id);
      },
    });
    for (const endpoint of GAME_PARTS) await readGamesWithChangedParts(job, endpoint, since, refreshed);
  });
}

/**
 * Chooses the wide picture of every game anew and leaves everything else as it
 * is. A catalog that was imported before there were such pictures needs it
 * once, and so does a change to the rule. It isn't an import of its own: it
 * says nothing about when the catalog was last up to date.
 */
export function importScenes({ sql, client, origin, signal, log = () => {} }: ImportOptions): Promise<"done" | "stopped"> {
  return withLock(sql, LOCK.import, "Another import is running on this database.", async () => {
    await claimOrigin(sql, origin);
    const lastId = (await client.highestId("games")) ?? -1;
    const job = { client, log };
    let nextId = 0;
    let withScene = 0;
    const report = progressLog(job, "wide pictures");
    const isStopped = () => signal?.aborted ?? false;
    const worker = async () => {
      while (nextId <= lastId && !isStopped()) {
        const from = nextId;
        nextId += IGDB_PAGE_SIZE;
        const games = await fetchWindow<IgdbGame>(job, { step: "wide pictures", endpoint: "games", fields: SCENE_FIELDS }, from, from + IGDB_PAGE_SIZE);
        if (games.length > 0) withScene += await storeScenes(sql, games);
        report(withScene, `id ${Math.min(nextId, lastId)} of ${lastId}`, false);
      }
    };
    await Promise.all(Array.from({ length: FETCH_AHEAD }, worker));
    if (isStopped()) return "stopped";
    report(withScene, `id ${lastId} of ${lastId}`, true);
    return "done";
  });
}

/**
 * Rows that belong to a game and carry their own change date. IGDB doesn't
 * promise to touch the game when one of them changes, so each is asked for.
 * Alternative names, covers, wide pictures and websites have no change date: only the game's
 * own change date or the next full import brings those.
 */
const GAME_PARTS = [
  "release_dates", "external_games", "involved_companies", "game_localizations", "collection_memberships",
];

async function runImport(
  kind: "full" | "update",
  options: ImportOptions & { restart?: boolean },
  work: (job: Job, changedSince: Date | null) => Promise<void>,
): Promise<ImportResult> {
  const { sql } = options;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  return withLock(sql, LOCK.import, "Another import is running on this database.", async () => {
    await claimOrigin(sql, options.origin);
    const { id, changedSince } = await openImport(sql, kind, now(), options.restart ?? false, log);
    const job: Job = { ...options, importId: id, now, log, signal: options.signal };
    try {
      await work(job, changedSince);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await sql`update imports set state = 'failed', error = ${message} where id = ${id}`;
      throw error;
    }
    const state = options.signal?.aborted ? "stopped" : "done";
    await sql`
      update imports set state = ${state}, error = null, finished_at = ${state === "done" ? now() : null}
      where id = ${id}`;
    return { importId: id, state };
  });
}

async function openImport(
  sql: Database,
  kind: "full" | "update",
  now: Date,
  restart: boolean,
  log: (message: string) => void,
): Promise<{ id: number; changedSince: Date | null }> {
  // The lock is ours, so an import that still says "running" was killed.
  // An update is outdated once any later import finished, a full import only by another full one.
  const [unfinished] = await sql<{ id: number; changed_since: Date | null }[]>`
    select id, changed_since from imports
    where kind = ${kind} and state <> 'done'
      and id > coalesce((
        select max(id) from imports where state = 'done' and (${kind} = 'update' or kind = 'full')
      ), 0)
    order by id desc limit 1`;
  if (unfinished && !restart) {
    log(`Going on with ${kind} import ${unfinished.id}.`);
    await sql`update imports set state = 'running', error = null where id = ${unfinished.id}`;
    return { id: unfinished.id, changedSince: unfinished.changed_since };
  }
  let changedSince: Date | null = null;
  if (kind === "update") {
    const [last] = await sql<{ started_at: Date }[]>`
      select started_at from imports where state = 'done' order by started_at desc limit 1`;
    if (!last) throw new Error("There is no finished import to update. Run a full import first.");
    changedSince = new Date(last.started_at.getTime() - OVERLAP);
  }
  const [created] = await sql<{ id: number }[]>`
    insert into imports (kind, state, changed_since, started_at)
    values (${kind}, 'running', ${changedSince}, ${now}) returning id`;
  return { id: created!.id, changedSince };
}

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

interface Read<T> {
  step: string;
  endpoint: string;
  fields: string;
  store: (tx: Transaction, rows: T[]) => Promise<void>;
}

/**
 * Reads an endpoint in windows of 500 ids. A window can't hold more rows than
 * one answer may have, and it doesn't depend on the one before, so several are
 * fetched at once while the pages are stored in order.
 */
async function readWindows<T extends { id: number }>(job: Job, read: Read<T>): Promise<void> {
  const saved = await readProgress(job, read.step);
  if (saved?.done || job.signal?.aborted) return;
  const lastId = saved?.lastId ?? (await job.client.highestId(read.endpoint)) ?? -1;
  let nextId = saved?.nextId ?? 0;
  if (nextId > 0) job.log(`${read.step}: going on from id ${nextId} of ${lastId}.`);

  const ahead: { end: number; rows: Promise<T[]> }[] = [];
  let fetchFrom = nextId;
  const fetchMore = () => {
    while (ahead.length < FETCH_AHEAD && fetchFrom <= lastId && !job.signal?.aborted) {
      const end = fetchFrom + IGDB_PAGE_SIZE;
      const rows = fetchWindow<T>(job, read, fetchFrom, end);
      // Reported when its turn comes. Until then it must not count as unhandled.
      rows.catch(() => {});
      ahead.push({ end, rows });
      fetchFrom = end;
    }
  };

  let stored = 0;
  const report = progressLog(job, read.step);
  if (lastId < 0) {
    await job.sql.begin((tx) => saveProgress(tx, job, read.step, { nextId: 0, lastId, rows: 0, done: true }));
  }
  for (fetchMore(); ahead.length > 0 && !job.signal?.aborted; fetchMore()) {
    const { end, rows: fetched } = ahead.shift()!;
    const rows = await fetched;
    const done = end > lastId;
    await job.sql.begin(async (tx) => {
      if (rows.length > 0) await read.store(tx, rows);
      await saveProgress(tx, job, read.step, { nextId: end, lastId, rows: rows.length, done });
    });
    nextId = end;
    stored += rows.length;
    report(stored, `id ${Math.min(end, lastId)} of ${lastId}`, done);
  }
}

/** Asks for one window, and for its halves when IGDB can't answer it in one go. */
async function fetchWindow<T extends { id: number }>(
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

function readTermsWhole(job: Job, term: TermEndpoint): Promise<void> {
  return readWindows<{ id: number }>(job, {
    step: term.endpoint,
    endpoint: term.endpoint,
    fields: termFields(term),
    store: (tx, rows) => storeTerms(tx, term, rows as unknown as Record<string, unknown>[]),
  });
}

/** Reads the rows that changed since a moment, a page at a time in id order. */
async function readChanges<T extends { id: number }>(job: Job, read: Read<T> & { since: number }): Promise<void> {
  const saved = await readProgress(job, read.step);
  let nextId = saved?.nextId ?? 0;
  let done = saved?.done ?? false;
  let stored = 0;
  const report = progressLog(job, read.step);
  let limit = IGDB_PAGE_SIZE;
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
    done = rows.length < limit;
    nextId = (rows.at(-1)?.id ?? nextId - 1) + 1;
    await job.sql.begin(async (tx) => {
      if (rows.length > 0) await read.store(tx, rows);
      await saveProgress(tx, job, read.step, { nextId, lastId: null, rows: rows.length, done });
    });
    stored += rows.length;
    report(stored, `changed rows up to id ${nextId - 1}`, done);
  }
}

function readChangedTerms(job: Job, term: TermEndpoint, since: number): Promise<void> {
  return readChanges<{ id: number }>(job, {
    step: term.endpoint,
    endpoint: term.endpoint,
    fields: termFields(term),
    since,
    store: (tx, rows) => storeTerms(tx, term, rows as unknown as Record<string, unknown>[]),
  });
}

interface GamePart {
  id: number;
  game?: number;
  uid?: string;
  external_game_source?: number;
}

function readGamesWithChangedParts(job: Job, endpoint: string, since: number, refreshed: Set<number>): Promise<void> {
  return readChanges<GamePart>(job, {
    step: endpoint,
    endpoint,
    fields: endpoint === "external_games" ? "game,uid,external_game_source" : "game",
    since,
    store: async (tx, parts) => {
      const owners = parts.flatMap((part) => part.game ?? []);
      const ids = new Set([...owners, ...(await gamesThatHeld(tx, parts))].filter((id) => !refreshed.has(id)));
      const games = await fetchGames(job, [...ids]);
      if (games.length > 0) await storeGames(tx, games, job.now());
      // A part can move because its game was merged into another. IGDB doesn't send the merged one anymore.
      const sent = new Set(games.map((game) => game.id));
      const gone = [...ids].filter((id) => !sent.has(id));
      await tx`update games set removed_at = ${job.now()} where igdb_id = any(${gone}::int[]) and removed_at is null`;
      for (const id of ids) refreshed.add(id);
    },
  });
}

/**
 * IGDB corrects a wrong shop id by moving it to another game. The game that
 * loses it isn't named, so it is looked up here, or both would claim the id.
 */
async function gamesThatHeld(tx: Transaction, parts: GamePart[]): Promise<number[]> {
  const ids = parts.flatMap(({ game, uid, external_game_source: source }) =>
    uid === undefined || source === undefined ? [] : [{ game: game ?? 0, uid, source }],
  );
  if (ids.length === 0) return [];
  const rows = await tx<{ igdb_id: number }[]>`
    select distinct g.igdb_id
    from jsonb_to_recordset(${tx.json(ids)}) as moved(game int, uid text, source int)
    join terms t on t.kind = 'external-source' and t.id = moved.source
    join external_ids e on e.source = lower(t.name) and e.external_id = moved.uid
    join games g on g.id = e.game_id
    where g.igdb_id <> moved.game`;
  return rows.map((row) => row.igdb_id);
}

async function fetchGames(job: Job, ids: number[]): Promise<IgdbGame[]> {
  if (ids.length === 0) return [];
  const halves = async () => {
    const middle = Math.ceil(ids.length / 2);
    return [...(await fetchGames(job, ids.slice(0, middle))), ...(await fetchGames(job, ids.slice(middle)))];
  };
  if (ids.length > IGDB_PAGE_SIZE) return halves();
  try {
    return await job.client.query<IgdbGame>(
      "games",
      `fields ${GAME_FIELDS}; where id = (${ids.join(",")}); limit ${IGDB_PAGE_SIZE};`,
    );
  } catch (error) {
    if (!(error instanceof IgdbOverloadError) || ids.length <= SMALLEST_WINDOW) throw error;
    return halves();
  }
}

/**
 * A full import touches every game IGDB has. One that nothing touched since it
 * began is gone from IGDB, and is hidden rather than deleted.
 */
async function markRemovedGames(job: Job): Promise<void> {
  const [count] = await job.sql<{ missing: number; present: number }[]>`
    select count(*) filter (where imported_at < i.started_at)::int as missing, count(*)::int as present
    from games, imports i
    where i.id = ${job.importId} and removed_at is null`;
  const { missing, present } = count!;
  if (missing === 0) return;
  if (missing > present * MAX_REMOVED_SHARE) {
    job.log(`${missing} of ${present} games were not in this import. That is too many to believe, so none is hidden.`);
    return;
  }
  await job.sql`
    update games set removed_at = ${job.now()}
    from imports i
    where i.id = ${job.importId} and removed_at is null and imported_at < i.started_at`;
  job.log(`${missing} games are gone from IGDB and are now hidden.`);
}

function progressLog(job: Pick<Job, "log">, step: string): (rows: number, position: string, done: boolean) => void {
  let last = 0;
  return (rows, position, done) => {
    if (!done && performance.now() - last < 5000) return;
    last = performance.now();
    job.log(`${step}: ${rows} rows, ${position}${done ? ", done" : ""}`);
  };
}
