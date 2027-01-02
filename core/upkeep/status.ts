import { lastOverLimit } from "../audit/index.ts";
import type { Queryable } from "../db/client.ts";
import { describeAiCost } from "../fingerprint/calls.ts";
import { missingFingerprints } from "../fingerprint/missing.ts";
import { readOrigin } from "../igdb/store.ts";
import { isDueApp, steamApps } from "../steam/sync.ts";
import { DAY, dueAt, HOUR, MINUTE, PLAN, readSteps, type StepState } from "./schedule.ts";

/** One failure happens to every source now and then. This many in a row need somebody. */
const TOO_MANY_FAILURES = 3;
/** Its other counts are in upkeep_steps. */
const SHOWN_OF_REBUILD = ["listed games", "scores", "Steam matches"];

export interface Problem {
  what: string;
  todo: string;
  /** It is worth a look some day, and no reason to call anybody. */
  canWait?: true;
}

/**
 * What somebody has to look after, now or when there is time. It reads a few
 * small tables, so a monitor can ask often. A made-up catalog needs no upkeep
 * and is always well.
 */
export async function readProblems(sql: Queryable, now = new Date()): Promise<Problem[]> {
  const origin = await readOrigin(sql);
  if (origin === "made-up") return [];
  const [{ first }] = await sql<[{ first: Date | null }]>`select min(started_at) as first from upkeep_runs`;
  if (!first) return [{ what: "Upkeep has never run on this database.", todo: "Start it with: npm run upkeep. docs/upkeep.md says how it runs by itself." }];
  const tooMany = (await lastOverLimit(sql)).map(({ says, count, most, isBroken }): Problem => ({
    what: `${says}: ${count.toLocaleString("en")}, and the limit is ${most.toLocaleString("en")}.`,
    todo: "npm run audit shows which. docs/catalog-quality.md says how to mend them.",
    ...(!isBroken && { canWait: true }),
  }));
  return [...(await readSteps(sql)).flatMap((state) => problemOf(state, first, now) ?? []), ...tooMany];
}

function problemOf({ step, lastDone, failures, killed, last, pausedUntil }: StepState, firstRun: Date, now: Date): Problem | null {
  const { title, late, longest } = PLAN[step];
  if (last?.state === "doubted" && failures > 0) {
    return { what: `${title}: ${last.error}`, todo: `Look at the numbers. If they are right: npm run upkeep -- --accept=${step}` };
  }
  if (failures >= TOO_MANY_FAILURES) {
    return { what: `${title} failed ${failures} times in a row: ${last?.error ?? "killed"}`, todo: `It is tried again ${pausedUntil ? moment(pausedUntil, now) : "in the next run"}. To try now: npm run upkeep -- --now=${step}` };
  }
  if (last?.state === "running" && now.getTime() - last.startedAt.getTime() > longest * 1.5) {
    return { what: `${title} has been running since ${moment(last.startedAt, now)}.`, todo: "Stop upkeep and start it again. It goes on where it was." };
  }
  if (killed >= TOO_MANY_FAILURES) {
    return { what: `${title} was killed ${killed} times and never came to its end.`, todo: "Look for what stops it, such as too little memory or a time limit." };
  }
  if (now.getTime() - (lastDone ?? firstRun).getTime() > late) {
    return { what: `${title} was last done ${lastDone ? moment(lastDone, now) : "never"}.`, todo: "Is the timer still running? See docs/upkeep.md." };
  }
  return null;
}

/** All of it for a person, in about ten lines. */
export async function describeStatus(sql: Queryable, now = new Date()): Promise<{ ok: boolean; lines: string[] }> {
  const problems = await readProblems(sql, now);
  const [urgent, waiting] = [problems.filter(({ canWait }) => !canWait), problems.filter(({ canWait }) => canWait)];
  const ok = urgent.length === 0;
  if ((await readOrigin(sql)) !== "igdb") return { ok, lines: ["This database doesn't hold the real catalog, so there is nothing to keep up to date."] };
  const states = await readSteps(sql);
  const later = waiting.length === 0 ? "" : ` ${waiting.length === 1 ? "One thing" : `${waiting.length} things`} can wait, see below.`;
  const lines = [ok ? `All is well.${later}` : `NOT WELL: ${urgent.length === 1 ? "one thing needs" : `${urgent.length} things need`} you, see below.${later}`];
  for (const state of states.filter(({ step }) => step !== "tidy")) lines.push(await describeStep(sql, state, now));
  const fingerprints = await describeFingerprints(sql, now);
  if (fingerprints) lines.push(`${"Fingerprints".padEnd(18)}${fingerprints}`);
  const aiCost = await describeAiCost(sql, now);
  if (aiCost) lines.push(`${"AI cost".padEnd(18)}${aiCost}`);
  const [run] = await sql<{ state: string; started_at: Date; finished_at: Date | null; steps: number }[]>`
    select state, started_at, finished_at, (select count(*)::int from upkeep_steps where run_id = r.id) as steps from upkeep_runs r order by id desc limit 1`;
  if (run) lines.push(`${"Last run".padEnd(18)}${moment(run.started_at, now).padEnd(14)}${run.state}, ${run.steps} ${run.steps === 1 ? "step" : "steps"}${run.finished_at ? ` in ${duration(run.finished_at.getTime() - run.started_at.getTime())}` : ""}`);
  for (const { what, todo } of urgent) lines.push(`! ${what}\n  ${todo}`);
  for (const { what, todo } of waiting) lines.push(`- ${what}\n  This can wait. ${todo}`);
  return { ok, lines };
}

async function describeStep(sql: Queryable, state: StepState, now: Date): Promise<string> {
  const { step, last, lastDone, failures, counts } = state;
  const due = await dueAt(sql, state, now);
  const next = last?.state === "running" ? "runs now" : due === null ? "nothing to do" : due <= now ? "due" : `next ${moment(due, now)}`;
  return `${PLAN[step].title.padEnd(18)}${(lastDone ? moment(lastDone, now) : "never").padEnd(14)}${next.padEnd(18)}${await detailsOf()}`.trimEnd();

  async function detailsOf(): Promise<string> {
    if (failures > 0) return `failed ${failures === 1 ? "once" : `${failures} times`}: ${last?.error ?? ""}`;
    if (step === "steam") return describeSteam(sql, now);
    // Somebody may have run it by hand since.
    if (step === "audit") return lastDone ? `${(await lastOverLimit(sql)).length} above their limit` : "";
    const shown = Object.entries(counts).filter(([what]) => step !== "rebuild" || SHOWN_OF_REBUILD.includes(what));
    return shown.map(([what, many]) => `${many.toLocaleString("en")} ${what}`).join(", ");
  }
}

async function describeSteam(sql: Queryable, now: Date): Promise<string> {
  const [{ apps, due, never, oldest }] = await sql<[{ apps: number; due: number; never: number; oldest: Date | null }]>`
    select count(*)::int as apps, (count(*) filter (where ${isDueApp(sql, now)} and state <> 'never asked'))::int as due,
      (count(*) filter (where state = 'never asked'))::int as never, min(votes_at) as oldest
    from (${steamApps(sql, now)}) apps`;
  return `${apps.toLocaleString("en")} games, ${due.toLocaleString("en")} due${never > 0 ? ` and ${never.toLocaleString("en")} never asked yet` : ""}${oldest ? `, oldest total ${moment(oldest, now)}` : ""}`;
}

async function describeFingerprints(sql: Queryable, now: Date): Promise<string | null> {
  const [list] = await sql`select from fingerprint_lists limit 1`;
  if (!list) return null;
  const { among, missing } = await missingFingerprints(sql, { now });
  const best = `${(among - missing.length).toLocaleString("en")} of the best known ${among.toLocaleString("en")} games have one`;
  const left = missing.filter(({ linedUp }) => !linedUp).length;
  return left === 0 ? best : `${best}, and ${left.toLocaleString("en")} without one are not lined up: npm run fingerprint -- missing`;
}

/** "3 h ago" or "in 2 days". */
export function moment(date: Date, now: Date): string {
  const apart = date.getTime() - now.getTime();
  const long = duration(Math.abs(apart));
  return apart > 0 ? `in ${long}` : `${long} ago`;
}

function duration(milliseconds: number): string {
  if (milliseconds < 90 * MINUTE) return `${Math.round(milliseconds / MINUTE)} min`;
  return milliseconds < 2 * DAY ? `${Math.round(milliseconds / HOUR)} h` : `${Math.round(milliseconds / DAY)} days`;
}
