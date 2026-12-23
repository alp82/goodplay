import { refreshCatalogScores } from "../catalog/rebuild.ts";
import type { Database, Fragment, Queryable } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { Doubt } from "../doubt.ts";
import { type Clock, sleepUntil, systemClock } from "../limiter.ts";
import { recordObservations } from "../scoring/observations.ts";
import { rescoreGames } from "../scoring/rebuild.ts";
import { countsForMain } from "../scoring/votes.ts";
import { type ReviewPart, type SteamAnswer, type SteamClient, STEAM_REVIEW_FILTERS } from "./client.ts";
import { type AppWithExtras, dueExtras, lastDays, storeExtras } from "./extras.ts";
import { growthPerDay, waitInDays } from "./pace.ts";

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
const QUEUE = 500;
/** With fewer reviews, half of them can be gone for good reasons. */
const ENOUGH_REVIEWS = 20;
/** One game can lose most of its reviews. When so many in a row do, Steam is at fault. */
const MAX_DOUBTS = 5;
/** A loss that Steam still reports after this long is real. */
const BELIEVED_AFTER = 20 * HOUR;
/** Unknown games that came out so recently go before the older ones, because a hit is unknown at first. */
const NEW_FOR = 90;

export interface SteamSyncOptions {
  sql: Database;
  client: SteamClient;
  /** Calls in this run at most. */
  limit?: number;
  /** Totals younger than this are left alone, whatever game they are of. Without it every game has its own pace. */
  maxAgeDays?: number;
  /** No call starts after this. The next run goes on from there. */
  until?: Date;
  /** A person has looked at the numbers and says that they are right, so nothing is doubted. */
  trust?: boolean;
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
  ended: "nothing left" | "limit reached" | "time is up" | "stopped" | "refused by Steam" | "too many errors";
}

/**
 * Fetches review totals for games whose Steam app is verified, the best known
 * new ones first, and between them what players said lately and on the Steam Deck.
 * Every answer is stored before the next game, so stopping at any moment loses
 * nothing, and the next run goes on with whatever is still due.
 */
export function syncSteamReviews(options: SteamSyncOptions): Promise<SteamSyncResult> {
  return withLock(options.sql, LOCK.steam, "Another Steam run is working on this database.", () => sync(options));
}

type GoodAnswer = Exclude<SteamAnswer, { kind: "slow-down" }>;

async function sync(options: SteamSyncOptions): Promise<SteamSyncResult> {
  const { sql, client, signal } = options;
  const clock = options.clock ?? systemClock;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  const limit = Math.min(options.limit ?? Infinity, await callsLeft(sql, now()));
  const spacing = options.spacing ?? 500;

  let calls = 0;
  let stored = 0;
  let errors = 0;
  let doubts = 0;
  let nextCall = clock.now();
  const startedAt = now();
  const done = (ended: SteamSyncResult["ended"]): SteamSyncResult => ({ calls, stored, ended });

  /** Steam's answer, however often it asks us to wait first. Or a word that says why this run ends. */
  const ask = async (appId: string, part?: ReviewPart): Promise<GoodAnswer | SteamSyncResult["ended"]> => {
    for (let refusals = 1; ; refusals += 1) {
      await sleepUntil(clock, nextCall, signal);
      if (signal?.aborted) return "stopped";
      if (calls >= limit) return "limit reached";
      if (options.until && now() >= options.until) return "time is up";
      calls += 1;
      await noteCall(sql, now());
      nextCall = clock.now() + spacing;
      const answer = await client.reviewTotals(appId, part);
      if (answer.kind !== "slow-down") return answer;
      if (refusals >= MAX_REFUSALS) return "refused by Steam";
      const wait = Math.max(answer.retryAfter ?? 0, Math.min(FIRST_WAIT * 2 ** (refusals - 1), LONGEST_WAIT));
      log(`Steam asks us to slow down. Waiting ${Math.round(wait / 1000)} s.`);
      nextCall = clock.now() + wait;
    }
  };

  const keep = async (app: DueApp, answer: GoodAnswer): Promise<void> => {
    errors = answer.kind === "error" ? errors + 1 : 0;
    if (answer.kind === "error") log(`Steam app ${app.appId}: ${answer.reason}`);
    const kept = await storeAnswer(sql, app, answer, now(), options.trust ?? false);
    if (kept === "stored" && answer.kind === "totals") stored += 1;
    if (kept === "doubted") doubts += 1;
    else if (app.votes >= ENOUGH_REVIEWS && answer.kind !== "error") doubts = 0;
    if (doubts >= MAX_DOUBTS) {
      throw new Doubt(`Steam says of ${doubts} known games in a row that most of their reviews are gone. Their totals stay as they were.`);
    }
  };

  const failed: string[] = [];
  /** Asks two more questions about some of the best known apps. Answers why the run ends, if it does. */
  const askExtras = async (apps: AppWithExtras[]): Promise<SteamSyncResult["ended"] | null> => {
    for (const app of apps) {
      const recent = await ask(app.appId, lastDays(now()));
      if (typeof recent === "string") return recent;
      const deck = recent.kind === "error" ? recent : await ask(app.appId, "steam-deck");
      if (typeof deck === "string") return deck;
      errors = deck.kind === "error" ? errors + 1 : 0;
      if (deck.kind === "error") failed.push(app.appId);
      else await storeExtras(sql, app, recent, deck, now());
      if (errors >= MAX_ERRORS) return "too many errors";
    }
    return null;
  };

  for (;;) {
    const queue = await dueApps(sql, now(), startedAt, options.maxAgeDays);
    const extras = await dueExtras(sql, now(), failed);
    if (queue.length === 0 && extras.length === 0) return done("nothing left");
    for (const app of queue) {
      const answer = await ask(app.appId);
      if (typeof answer === "string") return done(answer);
      await keep(app, answer);
      if (errors >= MAX_ERRORS) return done("too many errors");
      if (calls % 100 === 0) log(`${calls} questions asked, ${stored} totals stored`);
    }
    const ended = await askExtras(extras);
    if (ended) return done(ended);
  }
}

/** How many calls Steam still allows today. Calls are kept by the hour, so the one that has begun counts whole. */
export async function callsLeft(sql: Queryable, now: Date): Promise<number> {
  const [row] = await sql<{ calls: number }[]>`
    select coalesce(sum(calls), 0)::int as calls from steam_calls where hour > ${new Date(now.getTime() - DAY - HOUR)}`;
  return Math.max(DAILY_CALLS - row!.calls, 0);
}

/** Counted before the call, so that a run that is killed doesn't lose any. */
async function noteCall(sql: Database, at: Date): Promise<void> {
  await sql`
    insert into steam_calls (hour, calls) values (date_trunc('hour', ${at}::timestamptz), 1)
    on conflict (hour) do update set calls = steam_calls.calls + 1`;
}

interface DueApp {
  appId: string;
  gameId: number;
  /** The reviews that we know of, and when Steam last said so. */
  votes: number;
  votesAt: Date | null;
}

/**
 * Every app that is verified for a game, with what decides when it is asked
 * about: what came of the last call, and in how many days the next one is due.
 * An edition is as known as its game, because its reviews count for it.
 */
export const steamApps = (sql: Queryable, now: Date): Fragment => sql`
  select *, ${waitInDays(sql, { known: sql`known`, growth: sql`growth`, released: sql`release_date`, now })} as wait
  from (
    select e.id, e.external_id as app_id, e.game_id, c.release_date, s.checked_at, s.due_at, s.growth, coalesce(o.vote_count, 0) as votes, o.confirmed_at as votes_at,
      greatest(coalesce(c.popularity, 0), coalesce(o.vote_count, 0) / 200) as known,
      case
        when s.app_id is null then 'never asked'
        when s.result = 'reviews' and o.id is null then 'given to another game'
        else s.result
      end as state
    from external_ids e
    join games g on g.id = e.game_id and g.removed_at is null
    left join steam_checks s on s.app_id = e.external_id
    left join observations o on o.game_id = e.game_id and o.source = 'steam' and o.subject = e.external_id and o.ended_at is null
    left join foldings f on f.game_id = g.id
    left join catalog c on c.game_id = case when f.game_id is null or ${countsForMain(sql, sql`f.kind`, sql`e.source`)} then coalesce(f.main_game_id, g.id) end
    where e.source = 'steam' and e.decision = 'verified'
  ) app`;

/** Whether an app of `steamApps` is to be asked about now. */
export const isDueApp = (sql: Queryable, now: Date): Fragment => sql`
  case state
    when 'never asked' then true
    when 'given to another game' then true
    when 'error' then due_at <= ${now}
    else checked_at + wait * interval '1 day' <= ${now}
  end`;

/**
 * Apps that are due and that this run hasn't asked about. First come the known
 * games without an answer, so that short runs get further each time. Then the
 * old answers about known games, then what came out lately, and last the games
 * that hardly anyone knows, with add-ons.
 */
async function dueApps(sql: Database, now: Date, startedAt: Date, maxAgeDays?: number): Promise<DueApp[]> {
  return sql<DueApp[]>`
    select app_id as "appId", game_id as "gameId", votes, votes_at as "votesAt" from (${steamApps(sql, now)}) apps
    where ${isDueApp(sql, now)} and (checked_at is null or checked_at < ${startedAt}
      ${maxAgeDays === undefined ? sql`` : sql`and (state in ('error', 'given to another game') or checked_at <= ${new Date(now.getTime() - maxAgeDays * DAY)})`})
    order by case
        when known > 0 and state in ('reviews', 'no-reviews', 'unknown-app') then 2
        when known > 0 then 1
        when release_date > ${now}::date - ${NEW_FOR}::int then 3
        else 4
      end, known desc, id
    limit ${QUEUE}`;
}

/**
 * "taken" means that the app was taken from the game while Steam was asked, so
 * the answer is dropped. A doubted one is dropped too, and asked for again.
 */
async function storeAnswer(
  sql: Database,
  app: DueApp,
  answer: GoodAnswer,
  at: Date,
  trust: boolean,
): Promise<"stored" | "taken" | "doubted"> {
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const [match] = await tx`
      select from external_ids
      where game_id = ${app.gameId} and source = 'steam' and external_id = ${app.appId} and decision = 'verified'`;
    if (!match) return "taken";
    const votes = answer.kind === "totals" ? answer.positive + answer.negative : 0;
    if (answer.kind !== "error" && !trust && app.votes >= ENOUGH_REVIEWS && votes < app.votes / 2 && !(await isBelieved(tx, app, at))) {
      await noteFailure(tx, app, at, `Steam knows ${votes} reviews and had ${app.votes}`, true);
      return "doubted";
    }
    // An outage must not wipe what we know, so an error leaves the last totals in place.
    if (answer.kind === "error") {
      await noteFailure(tx, app, at, answer.reason, false);
      return "stored";
    }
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
              scaleMax: votes,
              voteCount: votes,
              url: `https://store.steampowered.com/app/${app.appId}/`,
              details: { label: answer.label, filters: STEAM_REVIEW_FILTERS },
            },
          ]
        : [],
      at,
    );
    await refreshCatalogScores(tx, await rescoreGames(tx, [app.gameId], at));
    const growth = app.votesAt ? growthPerDay({ votes: app.votes, at: app.votesAt }, votes, at) : null;
    await tx`
      insert into steam_checks (app_id, result, failures, checked_at, due_at, growth)
      values (${app.appId}, ${answer.kind === "totals" ? "reviews" : answer.kind}, 0, ${at}, ${at}, ${growth})
      on conflict (app_id) do update set
        result = excluded.result, error = null, failures = 0, checked_at = excluded.checked_at, due_at = excluded.due_at,
        growth = coalesce(excluded.growth, steam_checks.growth), doubted_at = null`;
    return "stored";
  }) as Promise<"stored" | "taken" | "doubted">;
}

/** Whether Steam has said for a day that the reviews are gone. */
async function isBelieved(tx: Queryable, app: DueApp, at: Date): Promise<boolean> {
  const [check] = await tx<{ doubted_at: Date | null }[]>`select doubted_at from steam_checks where app_id = ${app.appId}`;
  return check?.doubted_at ? at.getTime() - check.doubted_at.getTime() >= BELIEVED_AFTER : false;
}

/** The app is asked about again after an hour, then after two, and so on up to a week. */
async function noteFailure(tx: Queryable, app: DueApp, at: Date, error: string, doubted: boolean): Promise<void> {
  await tx`
    insert into steam_checks (app_id, result, error, failures, checked_at, due_at, doubted_at)
    values (${app.appId}, 'error', ${error}, 1, ${at}, ${new Date(at.getTime() + HOUR)}, ${doubted ? at : null})
    on conflict (app_id) do update set
      result = 'error', error = excluded.error, checked_at = excluded.checked_at, failures = steam_checks.failures + 1,
      due_at = ${at}::timestamptz + least(interval '1 hour' * 2 ^ least(steam_checks.failures, 10), interval '7 days'),
      doubted_at = coalesce(steam_checks.doubted_at, excluded.doubted_at)`;
}
