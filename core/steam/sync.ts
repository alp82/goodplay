import { refreshCatalogScores } from "../catalog/rebuild.ts";
import type { Database } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { type Clock, systemClock } from "../limiter.ts";
import { recordObservations } from "../scoring/observations.ts";
import { rescoreGames } from "../scoring/rebuild.ts";
import { type SteamAnswer, type SteamClient, STEAM_REVIEW_FILTERS } from "./client.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** Steam's terms allow 100,000 calls a day. */
export const DAILY_CALLS = 100_000;
/** After this many refusals in a row the run ends. The next run goes on from the same place. */
const MAX_REFUSALS = 6;
/** After this many errors in a row the connection or Steam is down, and going on would only skip the best known games. */
const MAX_ERRORS = 10;
const FIRST_WAIT = 30_000;
const LONGEST_WAIT = 15 * 60_000;
const QUEUE = 100;

export interface SteamSyncOptions {
  sql: Database;
  client: SteamClient;
  /** Calls in this run at most. */
  limit?: number;
  /** Totals younger than this are left alone. */
  maxAgeDays?: number;
  /** Time between two calls. Valve names no rate for calls without a key, only the daily limit. */
  spacing?: number;
  signal?: AbortSignal;
  clock?: Clock;
  now?: () => Date;
  log?: (message: string) => void;
}

export interface SteamSyncResult {
  calls: number;
  stored: number;
  ended: "nothing left" | "limit reached" | "stopped" | "refused by Steam" | "too many errors";
}

/**
 * Fetches review totals for games whose Steam app is verified, the best known
 * new ones first. Every answer is stored before the next call, so stopping at any
 * moment loses nothing, and the next run goes on with whatever is still due.
 */
export function syncSteamReviews(options: SteamSyncOptions): Promise<SteamSyncResult> {
  return withLock(options.sql, LOCK.steam, "Another Steam run is working on this database.", () => sync(options));
}

async function sync(options: SteamSyncOptions): Promise<SteamSyncResult> {
  const { sql, client, signal } = options;
  const clock = options.clock ?? systemClock;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  const left = DAILY_CALLS - (await callsSince(sql, new Date(now().getTime() - DAY)));
  const limit = Math.min(options.limit ?? left, left);
  const maxAge = (options.maxAgeDays ?? 7) * DAY;
  const spacing = options.spacing ?? 500;

  let calls = 0;
  let stored = 0;
  let refusals = 0;
  let errors = 0;
  let nextCall = clock.now();
  const startedAt = now();
  const done = (ended: SteamSyncResult["ended"]): SteamSyncResult => ({ calls, stored, ended });

  for (;;) {
    const queue = await dueApps(sql, now(), maxAge, startedAt);
    if (queue.length === 0) return done("nothing left");
    for (const app of queue) {
      for (;;) {
        await sleepUntil(clock, nextCall, signal);
        if (signal?.aborted) return done("stopped");
        if (calls >= limit) return done("limit reached");
        calls += 1;
        nextCall = clock.now() + spacing;
        const answer = await client.reviewTotals(app.appId);
        if (answer.kind !== "slow-down") {
          refusals = 0;
          errors = answer.kind === "error" ? errors + 1 : 0;
          const kept = await storeAnswer(sql, app, answer, now(), maxAge);
          if (kept && answer.kind === "totals") stored += 1;
          if (answer.kind === "error") log(`Steam app ${app.appId}: ${answer.reason}`);
          if (errors >= MAX_ERRORS) return done("too many errors");
          break;
        }
        refusals += 1;
        if (refusals >= MAX_REFUSALS) return done("refused by Steam");
        const wait = Math.max(answer.retryAfter ?? 0, Math.min(FIRST_WAIT * 2 ** (refusals - 1), LONGEST_WAIT));
        log(`Steam asks us to slow down. Waiting ${Math.round(wait / 1000)} s.`);
        nextCall = clock.now() + wait;
      }
      if (calls % 100 === 0) log(`${calls} apps asked, ${stored} totals stored`);
    }
  }
}

async function callsSince(sql: Database, since: Date): Promise<number> {
  const [row] = await sql<{ calls: number }[]>`
    select count(*)::int as calls from steam_checks where checked_at > ${since}`;
  return row!.calls;
}

interface DueApp {
  appId: string;
  gameId: number;
}

/**
 * Apps this run hasn't asked about whose totals are missing or old. First come
 * the known games without an answer, so that short runs get further each time.
 * Then old answers, and last the games that hardly anyone knows, with editions
 * and add-ons.
 */
async function dueApps(sql: Database, now: Date, maxAge: number, startedAt: Date): Promise<DueApp[]> {
  return sql<DueApp[]>`
    with apps as (
      select e.id, e.external_id, e.game_id, c.popularity, s.checked_at, s.due_at,
        case
          when s.app_id is null then 'never asked'
          when s.result = 'reviews' and not exists (
            select from observations o
            where o.game_id = g.id and o.source = 'steam' and o.subject = e.external_id and o.ended_at is null
          ) then 'given to another game'
          else s.result
        end as state
      from external_ids e
      join games g on g.id = e.game_id and g.removed_at is null
      left join steam_checks s on s.app_id = e.external_id
      left join catalog c on c.game_id = g.id
      where e.source = 'steam' and e.decision = 'verified'
    )
    select external_id as "appId", game_id as "gameId" from apps
    where state = 'never asked' or (checked_at < ${startedAt} and case state
        when 'given to another game' then true
        when 'reviews' then checked_at <= ${new Date(now.getTime() - maxAge)}
        else due_at <= ${now}
      end)
    order by case when state in ('reviews', 'no-reviews', 'unknown-app') then 2 when popularity > 0 then 1 else 3 end,
      popularity desc nulls last, id
    limit ${QUEUE}`;
}

/** Returns false when the app was taken from the game while Steam was asked. The answer is dropped then. */
async function storeAnswer(
  sql: Database,
  app: DueApp,
  answer: Exclude<SteamAnswer, { kind: "slow-down" }>,
  at: Date,
  maxAge: number,
): Promise<boolean> {
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const [match] = await tx`
      select from external_ids
      where game_id = ${app.gameId} and source = 'steam' and external_id = ${app.appId} and decision = 'verified'`;
    if (!match) return false;
    // An outage must not wipe what we know, so an error leaves the last totals in place.
    if (answer.kind !== "error") {
      await recordObservations(
        tx,
        "steam",
        [{ gameId: app.gameId, subject: app.appId }],
        answer.kind === "totals"
          ? [
              {
                gameId: app.gameId,
                source: "steam",
                audience: "players",
                subject: app.appId,
                measure: "positive-share",
                rawValue: answer.positive,
                scaleMax: answer.positive + answer.negative,
                voteCount: answer.positive + answer.negative,
                url: `https://store.steampowered.com/app/${app.appId}/`,
                details: { label: answer.label, filters: STEAM_REVIEW_FILTERS },
              },
            ]
          : [],
        at,
      );
      await rescoreGames(tx, [app.gameId], at);
      await refreshCatalogScores(tx, [app.gameId]);
    }
    const result = answer.kind === "totals" ? "reviews" : answer.kind;
    const error = answer.kind === "error" ? answer.reason : null;
    await tx`
      insert into steam_checks (app_id, result, error, failures, checked_at, due_at)
      values (${app.appId}, ${result}, ${error}, ${error ? 1 : 0}, ${at}, ${dueAt(answer.kind, at, maxAge)})
      on conflict (app_id) do update set
        result = excluded.result, error = excluded.error, checked_at = excluded.checked_at,
        failures = case when excluded.error is null then 0 else steam_checks.failures + 1 end,
        due_at = case
          when excluded.error is null then excluded.due_at
          else ${at}::timestamptz + least(interval '1 hour' * 2 ^ steam_checks.failures, interval '7 days')
        end`;
    return true;
  });
}

function dueAt(kind: SteamAnswer["kind"], at: Date, maxAge: number): Date {
  if (kind === "error") return new Date(at.getTime() + HOUR);
  // An app without reviews or without a page rarely changes.
  return new Date(at.getTime() + (kind === "totals" ? maxAge : 30 * DAY));
}

/** Sleeps in short steps, so a run can be stopped during a long wait. */
async function sleepUntil(clock: Clock, moment: number, signal: AbortSignal | undefined): Promise<void> {
  for (;;) {
    const left = moment - clock.now();
    if (left <= 0 || signal?.aborted) return;
    await clock.sleep(Math.min(left, 1000));
  }
}
