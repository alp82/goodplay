import type { Database, Queryable } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { Doubt } from "../doubt.ts";
import { IGDB_PAGE_SIZE } from "./client.ts";
import { hideGoneGames, keepGames, noteFindings, noteMergers, readChangedGames } from "./findings.ts";
import { assertStillTheSame } from "./guard.ts";
import { FETCH_AHEAD, fetchGames, fetchWindow, type ImportOptions, type Job, progressLog, readChanges, readWindows } from "./read.ts";
import { GAME_FIELDS, type IgdbGame, ROLL_CALL_FIELDS, SCENE_FIELDS } from "./shapes.ts";
import { claimOrigin, storeRatings, storeScenes, storeTerms } from "./store.ts";
import { TERM_ENDPOINTS, type TermEndpoint, termFields } from "./terms.ts";

/** An update looks back this much further than the last import began, for clock differences and late writes. */
const OVERLAP = 60 * 60 * 1000;
/** A roll call says how things are now, so one that stopped longer ago starts over. */
const ROLL_CALL_LASTS = 24 * 60 * 60 * 1000;

export type { ImportOptions } from "./read.ts";

export interface ImportResult {
  importId: number;
  state: "done" | "stopped";
  /** Games that were stored or got new ratings, and those that are hidden now. */
  stored: number;
  gone: number;
}

type Kind = "full" | "update" | "roll-call";

/** Reads the whole catalog. Goes on with an unfinished full import unless told to restart. */
export function importAll(options: ImportOptions & { restart?: boolean }): Promise<ImportResult> {
  return runImport("full", options, async (job) => {
    for (const term of TERM_ENDPOINTS) await readTermsWhole(job, term);
    await readWindows<IgdbGame>(job, {
      step: "games",
      endpoint: "games",
      fields: GAME_FIELDS,
      store: (tx, games) => keepGames(tx, job, games),
    });
    if (job.signal?.aborted) return;
    // It touched every game that IGDB has. One that nothing touched since it began may be gone.
    await job.sql`
      insert into import_findings (import_id, igdb_id, finding)
      select i.id, g.igdb_id, 'gone' from games g, imports i
      where i.id = ${job.importId} and g.removed_at is null and g.imported_at < i.started_at
      on conflict do nothing`;
    await hideGoneGames(job);
    await noteMergers(job);
  });
}

/**
 * Asks for the id, the checksum and the ratings of every game. That finds what
 * no change date tells: IGDB sends no list of the games that are gone, and
 * a few hundred games a day change without a new date. Games with another
 * checksum than ours are read whole.
 */
export function callTheRoll(options: ImportOptions): Promise<ImportResult> {
  return runImport("roll-call", options, async (job) => {
    const [{ last }] = await job.sql<[{ last: number | null }]>`select max(igdb_id) as last from games where removed_at is null`;
    await readWindows<IgdbGame>(job, {
      step: "roll-call",
      through: last ?? -1,
      endpoint: "games",
      fields: ROLL_CALL_FIELDS,
      store: async (tx, games, window) => {
        if (!job.trust) await assertStillTheSame(tx, games, ["critics", "players"]);
        job.stored += await storeRatings(tx, games, job.now(), job.inconsistentRatings);
        await noteFindings(tx, job, games, window);
      },
    });
    await readChangedGames(job);
    if (!job.signal?.aborted) await hideGoneGames(job);
    await noteMergers(job);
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
        await keepGames(tx, job, games);
        for (const game of games) refreshed.add(game.id);
      },
    });
    for (const endpoint of GAME_PARTS) await readGamesWithChangedParts(job, endpoint, since, refreshed);
    await hideGoneGames(job);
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
 * Alternative names, covers, wide pictures, websites, age ratings and how many can play have no change
 * date: only the game's own change date or the next full import brings those.
 */
const GAME_PARTS = [
  "release_dates", "external_games", "involved_companies", "game_localizations", "collection_memberships",
  "language_supports",
];

async function runImport(
  kind: Kind,
  options: ImportOptions & { restart?: boolean },
  work: (job: Job, changedSince: Date | null) => Promise<void>,
): Promise<ImportResult> {
  const { sql } = options;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  return withLock(sql, LOCK.import, "Another import is running on this database.", async () => {
    await claimOrigin(sql, options.origin);
    const { id, changedSince } = await openImport(sql, kind, now(), options.restart ?? false, log);
    const job: Job = {
      ...options, importId: id, now, log, signal: options.signal, trust: options.trust ?? false,
      stored: 0, gone: 0, inconsistentRatings: new Set(),
    };
    try {
      await work(job, changedSince);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await sql`update imports set state = ${error instanceof Doubt ? "doubted" : "failed"}, error = ${message} where id = ${id}`;
      throw error;
    } finally {
      if (job.inconsistentRatings.size > 0) {
        log(`IGDB games with inconsistent ratings: ${job.inconsistentRatings.size}. Kept the last values for those sides.`);
      }
    }
    const state = options.signal?.aborted ? "stopped" : "done";
    await sql`
      update imports set state = ${state}, error = null, finished_at = ${state === "done" ? now() : null}
      where id = ${id}`;
    return { importId: id, state, stored: job.stored, gone: job.gone };
  });
}

async function openImport(
  sql: Database,
  kind: Kind,
  now: Date,
  restart: boolean,
  log: (message: string) => void,
): Promise<{ id: number; changedSince: Date | null }> {
  // The lock is ours, so an import that still says "running" was killed.
  // An update is outdated once a later one finished, or a full import. A full import is only by another full one.
  // Whatever was doubted starts over, because IGDB may answer better the next time.
  const outdatedBy = { full: ["full"], update: ["full", "update"], "roll-call": ["full", "roll-call"] }[kind];
  const [unfinished] = await sql<{ id: number; changed_since: Date | null }[]>`
    select id, changed_since from imports
    where kind = ${kind} and state not in ('done', 'doubted')
      and id > coalesce((
        select max(id) from imports where state in ('done', 'doubted') and (kind = any(${outdatedBy}) and state = 'done' or kind = ${kind})
      ), 0)
      and (kind <> 'roll-call' or started_at > ${new Date(now.getTime() - ROLL_CALL_LASTS)})
    order by id desc limit 1`;
  if (unfinished && !restart) {
    log(`Going on with ${kind} import ${unfinished.id}.`);
    await sql`update imports set state = 'running', error = null where id = ${unfinished.id}`;
    return { id: unfinished.id, changedSince: unfinished.changed_since };
  }
  let changedSince: Date | null = null;
  if (kind === "update") {
    const [last] = await sql<{ started_at: Date }[]>`
      select started_at from imports where state = 'done' and kind <> 'roll-call' order by started_at desc limit 1`;
    if (!last) throw new Error("There is no finished import to update. Run a full import first.");
    changedSince = new Date(last.started_at.getTime() - OVERLAP);
  }
  const [created] = await sql<{ id: number }[]>`
    insert into imports (kind, state, changed_since, started_at)
    values (${kind}, 'running', ${changedSince}, ${now}) returning id`;
  return { id: created!.id, changedSince };
}

function readTermsWhole(job: Job, term: TermEndpoint): Promise<void> {
  return readWindows<{ id: number }>(job, {
    step: term.endpoint,
    endpoint: term.endpoint,
    fields: termFields(term),
    store: (tx, rows) => storeTerms(tx, term, rows as unknown as Record<string, unknown>[]),
  });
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
  let ids: number[] = [];
  let games: IgdbGame[] = [];
  return readChanges<GamePart>(job, {
    step: endpoint,
    endpoint,
    fields: endpoint === "external_games" ? "game,uid,external_game_source" : "game",
    since,
    prepare: async (parts) => {
      const owners = parts.flatMap((part) => part.game ?? []);
      ids = [...new Set([...owners, ...(await gamesThatHeld(job.sql, parts))])].filter((id) => !refreshed.has(id));
      games = await fetchGames(job, ids);
    },
    store: async (tx) => {
      if (games.length > 0) await keepGames(tx, job, games);
      // A part can move because its game was merged into another. IGDB doesn't send the merged one anymore.
      const sent = new Set(games.map((game) => game.id));
      const gone = ids.filter((id) => !sent.has(id));
      await tx`
        insert into import_findings (import_id, igdb_id, finding)
        select ${job.importId}::int, igdb_id, 'gone' from games where igdb_id = any(${gone}::int[]) and removed_at is null
        on conflict do nothing`;
      for (const id of ids) refreshed.add(id);
    },
  });
}

/**
 * IGDB corrects a wrong shop id by moving it to another game. The game that
 * loses it isn't named, so it is looked up here, or both would claim the id.
 */
async function gamesThatHeld(sql: Queryable, parts: GamePart[]): Promise<number[]> {
  const ids = parts.flatMap(({ game, uid, external_game_source: source }) =>
    uid === undefined || source === undefined ? [] : [{ game: game ?? 0, uid, source }],
  );
  if (ids.length === 0) return [];
  const rows = await sql<{ igdb_id: number }[]>`
    select distinct g.igdb_id
    from jsonb_to_recordset(${sql.json(ids)}) as moved(game int, uid text, source int)
    join terms t on t.kind = 'external-source' and t.id = moved.source
    join external_ids e on e.source = t.slug and e.external_id = moved.uid
    join games g on g.id = e.game_id
    where g.igdb_id <> moved.game`;
  return rows.map((row) => row.igdb_id);
}
