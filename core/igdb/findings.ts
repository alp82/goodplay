import type { Transaction } from "../db/client.ts";
import { count, Doubt, tooMany } from "../doubt.ts";
import { IGDB_PAGE_SIZE } from "./client.ts";
import { assertStillTheSame } from "./guard.ts";
import { fetchGames, type Job, progressLog, readWindows, type Window } from "./read.ts";
import type { IgdbGame } from "./shapes.ts";
import { storeGames } from "./store.ts";

/** IGDB loses a few games a day to merges and cleaning. More of the catalog than this at once is more likely a fault. */
const MAX_REMOVED_SHARE = 0.01;

/** Stores a page of games, unless it looks as if IGDB had lost half of what it knows. */
export async function keepGames(tx: Transaction, job: Job, games: IgdbGame[]): Promise<void> {
  if (!job.trust) await assertStillTheSame(tx, games);
  await storeGames(tx, games, job.now());
  job.stored += games.length;
}

/** Compares a window of a roll call with our games: which are missing in it, and which have changed or are new. */
export async function noteFindings(tx: Transaction, job: Job, games: IgdbGame[], { from, to }: Window): Promise<void> {
  const sent = games.map((game) => ({ igdb_id: game.id, checksum: game.checksum ?? null }));
  await tx`
    insert into import_findings (import_id, igdb_id, finding)
    select ${job.importId}::int, igdb_id, case when s.is_there then 'changed' else 'gone' end
    from (select igdb_id, source_checksum, removed_at from games where igdb_id >= ${from} and igdb_id < ${to}) g
    full join (
      select igdb_id, checksum, true as is_there from jsonb_to_recordset(${tx.json(sent)}) as r(igdb_id int, checksum text)
    ) s using (igdb_id)
    where case when s.is_there then g.source_checksum is distinct from s.checksum or g.removed_at is not null else g.removed_at is null end
    on conflict do nothing`;
}

const findings = async (job: Job, finding: "gone" | "changed", after = 0): Promise<number[]> =>
  (await job.sql<{ igdb_id: number }[]>`
    select igdb_id from import_findings where import_id = ${job.importId} and finding = ${finding} and igdb_id > ${after}
    order by igdb_id limit ${IGDB_PAGE_SIZE}`).map((row) => row.igdb_id);

/** Reads the games whole that a roll call found new or changed. */
export async function readChangedGames(job: Job): Promise<void> {
  const report = progressLog(job, "changed games");
  for (let read = 0; !job.signal?.aborted; ) {
    const ids = await findings(job, "changed");
    if (ids.length === 0) return;
    const games = await fetchGames(job, ids);
    const sent = games.map((game) => game.id);
    await job.sql.begin(async (tx) => {
      if (games.length > 0) await keepGames(tx, job, games);
      await tx`delete from import_findings where import_id = ${job.importId} and igdb_id = any(${sent}::int[])`;
      // It was there a moment ago and isn't anymore.
      await tx`update import_findings set finding = 'gone' where import_id = ${job.importId} and igdb_id = any(${ids}::int[])`;
    });
    read += ids.length;
    report(read, `up to id ${ids.at(-1)}`, ids.length < IGDB_PAGE_SIZE);
  }
}

/**
 * Hides the games that this import didn't see. Each is asked for once more by
 * its id, so that a gap in an answer hides nothing. Hidden ones are not deleted,
 * and come back when IGDB sends them again.
 */
export async function hideGoneGames(job: Job): Promise<void> {
  const [{ gone, present }] = await job.sql<[{ gone: number; present: number }]>`
    select (select count(*)::int from import_findings where import_id = ${job.importId} and finding = 'gone') as gone,
      (select count(*)::int from games where removed_at is null) as present`;
  if (!job.trust && tooMany(gone, present, MAX_REMOVED_SHARE)) {
    throw new Doubt(`${count(gone)} of ${count(present)} games are missing at IGDB. That is too many to believe, so none is hidden.`);
  }
  // Asked for together with them. When even this one is missing, the answer is broken.
  const [control] = await job.sql<{ igdb_id: number }[]>`
    select igdb_id from games g where removed_at is null and source_checksum is not null
      and not exists (select from import_findings where import_id = ${job.importId} and igdb_id = g.igdb_id)
    order by imported_at desc, igdb_id limit 1`;
  for (let after = 0; !job.signal?.aborted; ) {
    const ids = await findings(job, "gone", after);
    const last = ids.at(-1);
    if (last === undefined) break;
    after = last;
    const games = await fetchGames(job, [...ids, ...(control ? [control.igdb_id] : [])]);
    const sent = new Set(games.map((game) => game.id));
    if (control && !job.trust && !sent.has(control.igdb_id)) {
      throw new Doubt(`IGDB sent ${count(games.length)} of ${count(ids.length + 1)} games, and none of those that it knew a moment ago. None is hidden.`);
    }
    await job.sql.begin(async (tx) => {
      if (games.length > 0) await keepGames(tx, job, games);
      const hidden = await tx`
        update games set removed_at = ${job.now()} where igdb_id = any(${ids.filter((id) => !sent.has(id))}::int[]) and removed_at is null`;
      await tx`delete from import_findings where import_id = ${job.importId} and igdb_id = any(${ids}::int[])`;
      job.gone += hidden.count;
    });
  }
  if (job.gone > 0) job.log(`${job.gone} games are gone from IGDB and are now hidden.`);
}

interface Report {
  id: number;
  entity_type?: { name?: string };
  report_type?: { name?: string };
  source_item_id?: number;
  target_item_id?: number;
}

/**
 * Notes which game a merged one became. IGDB has said so in reports since
 * December 2025. Of 500 games with one, 9 were still there, so a report alone
 * hides nothing.
 */
export async function noteMergers(job: Job): Promise<void> {
  await readWindows<Report>(job, {
    step: "reports",
    endpoint: "reports",
    fields: "entity_type.name,report_type.name,source_item_id,target_item_id",
    store: async (tx, reports) => {
      // The last word about a game counts.
      const became = new Map(reports.flatMap(({ entity_type: entity, report_type: type, source_item_id: from, target_item_id: to }) =>
        entity?.name === "Game" && type?.name === "Duplicate" && from && to && from !== to ? [[from, to] as const] : []));
      const rows = [...became].map(([from, to]) => ({ igdb_id: from, became: to }));
      await tx`
        update games g set became_igdb_id = r.became from jsonb_to_recordset(${tx.json(rows)}) as r(igdb_id int, became int)
        where g.igdb_id = r.igdb_id and g.became_igdb_id is distinct from r.became`;
    },
  });
}
