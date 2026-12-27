import type { Database, Queryable } from "../db/client.ts";
import { type Clock, sleepUntil, systemClock } from "../limiter.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** Leave 25 hourly buckets of 100 calls for libraries, even across a restart. */
export const DAILY_CALLS = 97_500;
/** After this many refusals in a row the run ends. The next run goes on from the same place. */
const MAX_REFUSALS = 6;
/** After this many errors in a row the connection or Steam is down, and going on would only skip the best known games. */
export const MAX_ERRORS = 10;
const FIRST_WAIT = 30_000;
const LONGEST_WAIT = 15 * 60_000;

export interface CallOptions {
  sql: Database;
  /** Calls in this run at most. */
  limit?: number;
  /** No call starts after this. The next run goes on from there. */
  until?: Date;
  /** Time between two calls. Valve names no rate for calls without a key, only the daily limit. */
  spacing?: number;
  signal?: AbortSignal;
  clock?: Clock;
  now?: () => Date;
  log?: (message: string) => void;
}

/** Why no call can be made any more. */
export type Ended = "limit reached" | "time is up" | "stopped" | "refused by Steam";

interface SlowDown {
  kind: "slow-down";
  retryAfter: number | undefined;
}

export interface Line {
  /** Calls that this run has made. */
  readonly calls: number;
  /** Steam's answer, however often it asks us to wait first. Or a word that says why this run ends. */
  ask<Answer extends { kind: string }>(question: () => Promise<Answer | SlowDown>): Promise<Exclude<Answer, SlowDown> | Ended>;
}

/** Whoever asks Steam for upkeep goes through here: one call after the other, each of them counted. Hold `LOCK.steam` for as long as you use it. */
export async function openLine(options: CallOptions): Promise<Line> {
  const { sql, signal, until, spacing = 500, clock = systemClock, now = () => new Date(), log = () => {} } = options;
  const limit = Math.min(options.limit ?? Infinity, await callsLeft(sql, now()));
  let calls = 0;
  let nextCall = clock.now();
  return {
    get calls() {
      return calls;
    },
    async ask<Answer extends { kind: string }>(question: () => Promise<Answer | SlowDown>) {
      for (let refusals = 1; ; refusals += 1) {
        await sleepUntil(clock, nextCall, signal);
        if (signal?.aborted) return "stopped";
        if (calls >= limit) return "limit reached";
        if (until && now() >= until) return "time is up";
        calls += 1;
        await noteCall(sql, now());
        nextCall = clock.now() + spacing;
        const answer = await question();
        if (!isSlowDown(answer)) return answer as Exclude<Answer, SlowDown>;
        if (refusals >= MAX_REFUSALS) return "refused by Steam";
        const wait = Math.max(answer.retryAfter ?? 0, Math.min(FIRST_WAIT * 2 ** (refusals - 1), LONGEST_WAIT));
        log(`Steam asks us to slow down. Waiting ${Math.round(wait / 1000)} s.`);
        nextCall = clock.now() + wait;
      }
    },
  };
}

const isSlowDown = (answer: { kind: string }): answer is SlowDown => answer.kind === "slow-down";

/** How many calls Steam still allows today. Calls are kept by the hour, so the one that has begun counts whole. */
export async function callsLeft(sql: Queryable, now: Date): Promise<number> {
  const [row] = await sql<[{ calls: number }]>`
    select coalesce(sum(calls), 0)::int as calls from steam_calls where hour > ${new Date(now.getTime() - DAY - HOUR)}`;
  return Math.max(DAILY_CALLS - row.calls, 0);
}

/** Counted before the call, so that a run that is killed doesn't lose any. */
async function noteCall(sql: Database, at: Date): Promise<void> {
  await sql`
    insert into steam_calls (hour, calls) values (date_trunc('hour', ${at}::timestamptz), 1)
    on conflict (hour) do update set calls = steam_calls.calls + 1`;
}
