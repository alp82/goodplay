import type { Database, Queryable } from "../db/client.ts";
import { inDigits } from "../language.ts";
import { MODEL, type Effort, type Reply } from "./claude.ts";

const LATEST = 200;
/** The limits come in whole points. Fewer of them say nothing about the cost of a game. */
const ENOUGH_POINTS = 3;
const WEEK = "seven_day";
const LIMIT_NAME = new Map(Object.entries({ [WEEK]: "of the week", five_hour: "of the five hours" }));

export interface CallNote {
  version: string;
  game: number;
  effort: Effort;
  outcome: "stored" | "refused" | Exclude<Reply["kind"], "answer">;
  seconds: number;
  tokens?: number;
  /** 1 for the first account of the run, 2 for the second. */
  account: number;
  limits?: Record<string, number>;
  at: Date;
}

export async function noteCall(sql: Database, call: CallNote): Promise<void> {
  await sql`
    insert into fingerprint_calls (version, game_id, effort, outcome, seconds, tokens, account, limits, called_at)
    values (${call.version}, ${call.game}, ${call.effort}, ${call.outcome}, ${call.seconds}, ${call.tokens ?? null}, ${call.account},
      ${call.limits ? sql.json(call.limits) : null}, ${call.at})`;
}

export interface CallRow {
  effort: string;
  outcome: CallNote["outcome"];
  seconds: number;
  tokens: number | null;
  account: number;
  limits: Record<string, number> | null;
  at: Date;
}

export interface EffortCost {
  effort: string;
  /** Answers that were stored. */
  answers: number;
  calls: number;
  /** For each stored answer, with what refused ones took. */
  tokens: number;
  /** The same for the latest answers, because less known games take less. */
  latestTokens: number;
  /** Of one call that brought an answer. */
  seconds: number;
  /** Points of the week's limit for 1,000 answers like the latest. Null while too little was used to tell. */
  weekPoints: number | null;
}

export interface Costs {
  efforts: EffortCost[];
  /** The account that was used last, and how full its limits were. */
  account: { number: number; limits: Record<string, number>; at: Date } | null;
}

export async function readCosts(sql: Queryable, version: string): Promise<Costs> {
  return measureCosts(await sql<CallRow[]>`
    select effort, outcome, seconds, tokens, account, limits, called_at as at from fingerprint_calls where version = ${version} order by id`);
}

/** Works out what a game takes with each effort, from all calls in the order in which they ended. */
export function measureCosts(calls: CallRow[]): Costs {
  const perToken = pointsPerToken(calls);
  const efforts = [...Map.groupBy(calls, (call) => call.effort)].flatMap(([effort, own]): EffortCost[] => {
    const answered = own.filter((call) => call.tokens !== null);
    const perAnswer = (some: CallRow[]) => sum(some.map((call) => call.tokens ?? 0)) / some.filter((call) => call.outcome === "stored").length;
    const answers = own.filter((call) => call.outcome === "stored").length;
    if (answers === 0) return [];
    const latest = own.slice(own.indexOf(own.filter((call) => call.outcome === "stored").at(-LATEST) ?? own[0]!));
    const latestTokens = perAnswer(latest);
    return [{
      effort, answers, calls: own.length, tokens: Math.round(perAnswer(own)), latestTokens: Math.round(latestTokens),
      seconds: Math.round(sum(answered.map((call) => call.seconds)) / answered.length), weekPoints: perToken === null ? null : perToken * latestTokens * 1000,
    }];
  });
  const last = calls.findLast((call) => call.limits !== null && Object.keys(call.limits).length > 0);
  return { efforts, account: last ? { number: last.account, limits: last.limits!, at: last.at } : null };
}

/** How many points of the week's limit one written token takes. Others use the account too, so it is at most that. */
function pointsPerToken(calls: CallRow[]): number | null {
  let points = 0;
  let tokens = 0;
  for (const own of Map.groupBy(calls.filter((call) => call.limits?.[WEEK] !== undefined), (call) => call.account).values()) {
    let full = own[0]!.limits![WEEK]!;
    // What the first call took is in its own reading already.
    for (const call of own.slice(1)) {
      const now = call.limits![WEEK]!;
      // Calls end in another order than they were counted. A big step down is a new week.
      if (now > full) points += (now - full) * 100;
      if (now > full || now < full - 0.05) full = now;
      tokens += call.tokens ?? 0;
    }
  }
  return points >= ENOUGH_POINTS && tokens > 0 ? points / tokens : null;
}

/** Points of the week's limit that are used, or null when the account doesn't say. */
export function weekUsed(limits: Record<string, number> | undefined): number | null {
  const share = limits?.[WEEK];
  return share === undefined ? null : Math.round(share * 100);
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function describeLimits(limits: Record<string, number>): string {
  return Object.entries(limits).map(([name, used]) => `${Math.round(used * 100)}% ${LIMIT_NAME.get(name) ?? `of ${name.replaceAll("_", " ")}`}`).join(" and ");
}


export interface DailyAiCost {
  day: string;
  model: string;
  kind: string;
  calls: number;
  stored: number;
  tokens: number;
  seconds: number;
}

/** Reads daily AI writer usage from `fingerprint_calls`, grouped by UTC day, model and kind. */
export async function readDailyAiCost(sql: Queryable, { days = 30, now = new Date() }: { days?: number; now?: Date } = {}): Promise<DailyAiCost[]> {
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const rows = await sql<{ day: string; version: string; effort: string; calls: number; stored: number; tokens: number; seconds: number }[]>`
    select to_char(called_at at time zone 'UTC', 'YYYY-MM-DD') as day,
      version, effort,
      count(*)::int as calls,
      count(*) filter (where outcome = 'stored')::int as stored,
      coalesce(sum(tokens), 0)::int as tokens,
      coalesce(sum(seconds), 0)::int as seconds
    from fingerprint_calls
    where called_at >= ${since}
    group by 1, 2, 3
    order by 1 desc, 2, 3`;
  return rows.map(({ day, version, effort, calls, stored, tokens, seconds }) => ({
    day,
    model: MODEL,
    kind: `fingerprints:${version}/${effort}`,
    calls,
    stored,
    tokens,
    seconds,
  }));
}

/** Formats daily AI cost rows as a plain aligned table for the terminal. */
export function formatAiCost(rows: DailyAiCost[]): string {
  if (rows.length === 0) return "No AI calls recorded in this window.";
  const header = `${"Day".padEnd(12)}${"Model".padEnd(18)}${"Kind".padEnd(28)}${"Calls".padStart(7)}${"Stored".padStart(8)}${"Tokens".padStart(11)}${"Time".padStart(8)}`;
  const body = rows.map((row) =>
    `${row.day.padEnd(12)}${row.model.padEnd(18)}${row.kind.padEnd(28)}${String(row.calls).padStart(7)}${String(row.stored).padStart(8)}${inDigits(row.tokens).padStart(11)}${`${row.seconds}s`.padStart(8)}`);
  const totals = rows.reduce((acc, row) => ({ calls: acc.calls + row.calls, stored: acc.stored + row.stored, tokens: acc.tokens + row.tokens, seconds: acc.seconds + row.seconds }), { calls: 0, stored: 0, tokens: 0, seconds: 0 });
  const footer = `${"Total".padEnd(58)}${String(totals.calls).padStart(7)}${String(totals.stored).padStart(8)}${inDigits(totals.tokens).padStart(11)}${`${totals.seconds}s`.padStart(8)}`;
  return [header, ...body, footer].join("\n");
}

/** One concise line for `npm run upkeep -- status`. */
export async function describeAiCost(sql: Queryable, now = new Date()): Promise<string | null> {
  const rows = await readDailyAiCost(sql, { days: 30, now });
  if (rows.length === 0) return null;
  const calls = rows.reduce((acc, r) => acc + r.calls, 0);
  const stored = rows.reduce((acc, r) => acc + r.stored, 0);
  const tokens = rows.reduce((acc, r) => acc + r.tokens, 0);
  return `last 30d: ${inDigits(calls)} calls (${inDigits(stored)} stored), ${inDigits(tokens)} tokens (${MODEL}, fingerprints)`;
}
