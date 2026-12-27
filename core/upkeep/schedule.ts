import type { Queryable } from "../db/client.ts";
import { readOrigin } from "../igdb/store.ts";
import type { SourceId } from "../sources.ts";
import { dueExtras } from "../steam/extras.ts";
import { callsLeft } from "../steam/calls.ts";
import { ITEMS_AT_ONCE } from "../steam/client.ts";
import { dueInStore } from "../steam/store.ts";
import { isDueApp, steamApps } from "../steam/sync.ts";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Every source has a step of its own, IGDB three and Steam two. */
type IgdbStep = "full" | "changes" | "roll-call";
export type StepName = "backup" | IgdbStep | Exclude<SourceId, "igdb"> | "store" | "rebuild" | "audit" | "tidy";

interface Plan {
  title: string;
  /** How long it stays good. The audit and Steam go by something else. */
  every: number;
  /** Older than this is a reason to look after it. */
  late: number;
  /** A step that takes longer hangs. */
  longest: number;
}

/** These keep notes of their own, which also know what a person started by hand. */
const WITH_NOTES: StepName[] = ["full", "changes", "roll-call", "wikidata", "wikipedia", "audit"];

/**
 * In the order in which they are done. The backup comes before anything that
 * writes, the sources before the calculation, the audit right behind it, and
 * Steam after it, because it decides which app belongs to which game.
 */
export const PLAN: Record<StepName, Plan> = {
  backup: { title: "Backup", every: DAY, late: 3 * DAY, longest: HOUR },
  full: { title: "IGDB, everything", every: 7 * DAY, late: 21 * DAY, longest: 3 * HOUR },
  changes: { title: "IGDB, changes", every: 6 * HOUR, late: 2 * DAY, longest: 3 * HOUR },
  "roll-call": { title: "IGDB, roll call", every: DAY, late: 4 * DAY, longest: 2 * HOUR },
  wikidata: { title: "Wikidata", every: 3 * DAY, late: 14 * DAY, longest: 4 * HOUR },
  wikipedia: { title: "Wikipedia", every: 7 * DAY, late: 21 * DAY, longest: 3 * HOUR },
  rebuild: { title: "Rebuild", every: DAY, late: 3 * DAY, longest: 2 * HOUR },
  // It follows the rebuild, and that one says so when nothing runs any more.
  audit: { title: "Audit", every: 0, late: Infinity, longest: HOUR },
  // The next rebuild takes what it brings into the catalog. It has none of its own, because a day's new games are few.
  store: { title: "Steam shop", every: DAY, late: Infinity, longest: 2 * HOUR },
  steam: { title: "Steam totals", every: 0, late: 3 * DAY, longest: 2 * HOUR },
  tidy: { title: "Tidying up", every: 7 * DAY, late: 60 * DAY, longest: HOUR },
};

export const STEPS = Object.keys(PLAN) as StepName[];

const [FIRST_PAUSE, LONGEST_PAUSE] = [15 * MINUTE, 12 * HOUR];
/** With fewer calls left to Steam today, it waits until more are free. */
const WORTH_STARTING = 500;

/** A quarter of an hour after the first failure, then twice as long each time, up to half a day. */
export function pauseAfter(failures: number): number {
  return failures === 0 ? 0 : Math.min(FIRST_PAUSE * 2 ** (failures - 1), LONGEST_PAUSE);
}

export interface StepState {
  step: StepName;
  /** When the last good one began, also when a person started it by hand. */
  lastDone: Date | null;
  counts: Record<string, number>;
  /** Failures and doubts since then. */
  failures: number;
  /** How often it was killed since then. */
  killed: number;
  last: { state: string; startedAt: Date; finishedAt: Date | null; error: string | null } | null;
  /** Not before this, because it failed. */
  pausedUntil: Date | null;
}

/** How each step stands. This reads a few small tables only, so a monitor can ask often. */
export async function readSteps(sql: Queryable): Promise<StepState[]> {
  const rows = await sql<{
    step: StepName; done_at: Date | null; counts: Record<string, number> | null; failures: number; killed: number;
    state: string | null; started_at: Date | null; finished_at: Date | null; error: string | null;
  }[]>`
    select w.step, d.started_at as done_at, d.counts, l.state, l.started_at, l.finished_at, l.error,
      (select count(*)::int from upkeep_steps f where f.step = w.step and f.state in ('failed', 'doubted') and f.id > coalesce(d.id, 0)) as failures,
      (select count(*)::int from upkeep_steps f where f.step = w.step and f.state = 'killed' and f.id > coalesce(d.id, 0)) as killed
    from unnest(${STEPS}::text[]) w(step)
    left join lateral (select * from upkeep_steps where step = w.step and state = 'done' order by id desc limit 1) d on true
    left join lateral (select * from upkeep_steps where step = w.step order by id desc limit 1) l on true`;
  const [byHand] = await sql<[{ full: Date | null; changes: Date | null; "roll-call": Date | null; wikidata: Date | null; wikipedia: Date | null; audit: Date | null }]>`
    select max(started_at) filter (where kind = 'full') as "full", max(started_at) filter (where kind in ('full', 'update')) as changes,
      max(started_at) filter (where kind in ('full', 'roll-call')) as "roll-call",
      (select max(listed_at) from wikidata_lists l where not exists (
        select from wikidata_items i
        where i.removed_at is null and i.read_version is distinct from i.listed_version and (i.read_at is null or i.read_at < l.listed_at))) as wikidata,
      (select max(listed_at) from wikipedia_lists l where not exists (
        select from wikipedia_articles a
        where a.removed_at is null and a.read_revision is distinct from a.listed_revision and (a.read_at is null or a.read_at < l.listed_at))) as wikipedia,
      (select max(ran_at) from audits) as audit
    from imports where state = 'done'`;
  return rows.map((row) => {
    const lastDone = WITH_NOTES.includes(row.step) ? byHand[row.step as keyof typeof byHand] : row.done_at;
    const failures = lastDone && row.started_at && lastDone > row.started_at ? 0 : row.failures;
    const failedAt = row.finished_at ?? row.started_at;
    return {
      step: row.step, lastDone, counts: row.counts ?? {}, failures, killed: row.killed,
      last: row.state && row.started_at ? { state: row.state, startedAt: row.started_at, finishedAt: row.finished_at, error: row.error } : null,
      pausedUntil: failures > 0 && failedAt ? new Date(failedAt.getTime() + pauseAfter(failures)) : null,
    };
  });
}

/** When a step is to be done next. Null when there is nothing for it to do. */
export async function dueAt(sql: Queryable, state: StepState, now: Date): Promise<Date | null> {
  const due = await wantedAt(sql, state, now);
  return due && state.pausedUntil && state.pausedUntil > due ? state.pausedUntil : due;
}

async function wantedAt(sql: Queryable, { step, lastDone }: StepState, now: Date): Promise<Date | null> {
  if (step === "store") return storeWantedAt(sql, lastDone, now);
  if (step === "steam") return (await callsLeft(sql, now)) >= WORTH_STARTING && (await hasDueApp(sql, now)) ? now : null;
  if (step === "audit") return (await hasNewCatalog(sql, lastDone)) ? now : null;
  // Without a first import there is nothing that could have changed.
  if (!lastDone) return step === "changes" || step === "roll-call" ? null : now;
  if (step === "rebuild" && (await hasNews(sql, lastDone))) return now;
  return new Date(lastDone.getTime() + PLAN[step].every);
}

/** A full question is asked at once. The few apps that are new since are asked about once a day. */
async function storeWantedAt(sql: Queryable, lastDone: Date | null, now: Date): Promise<Date | null> {
  const due = (await callsLeft(sql, now)) >= WORTH_STARTING ? (await dueInStore(sql, now)).length : 0;
  if (due === 0) return null;
  return lastDone && due < ITEMS_AT_ONCE ? new Date(lastDone.getTime() + PLAN.store.every) : now;
}

/** Whether a migration or a source changed anything since the last rebuild began. */
async function hasNews(sql: Queryable, since: Date): Promise<boolean> {
  const [row] = await sql<[{ news: boolean }]>`
    select exists (select from migrations where applied_at > ${since})
      or exists (select from imports where state = 'done' and finished_at > ${since})
      or exists (select from games where imported_at > ${since})
      or exists (select from wikidata_items where read_at > ${since} or removed_at > ${since})
      or exists (select from wikipedia_articles where read_at > ${since} or removed_at > ${since}) as news`;
  return row.news;
}

/** Whether a rebuild has ended since. The audit looks for real games, so a made-up catalog has nothing for it. */
async function hasNewCatalog(sql: Queryable, since: Date | null): Promise<boolean> {
  if ((await readOrigin(sql)) !== "igdb") return false;
  const [row] = await sql<[{ rebuilt: boolean }]>`
    select exists (select from upkeep_steps where step = 'rebuild' and state = 'done' and finished_at > coalesce(${since}, '-infinity'::timestamptz)) as rebuilt`;
  return row.rebuilt;
}

async function hasDueApp(sql: Queryable, now: Date): Promise<boolean> {
  const [row] = await sql<[{ due: boolean }]>`select exists (select from (${steamApps(sql, now)}) apps where ${isDueApp(sql, now)}) as due`;
  return row.due || (await dueExtras(sql, now)).length > 0;
}
