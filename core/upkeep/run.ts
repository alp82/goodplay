import { backupFolder } from "../backup/index.ts";
import type { Database } from "../db/client.ts";
import { reportServerError } from "../errors.ts";
import { formatStructured } from "../log.ts";
import { LOCK, LockTaken, withLock } from "../db/locks.ts";
import { Doubt } from "../doubt.ts";
import { claimOrigin } from "../igdb/store.ts";
import { dueAt, HOUR, MINUTE, PLAN, readSteps, STEPS, type StepName } from "./schedule.ts";
import { type Sources, type StepResult, WORK } from "./steps.ts";

/** A step that has just ended isn't started again at once, or a mistake in its schedule would keep it going for ever. */
const REST = 5 * MINUTE;
const IN_TURNS: StepName[] = ["store", "steam"];

export interface UpkeepOptions {
  sql: Database;
  sources: Sources;
  /** The folders that hold the backups of every database: one, and a second one on another disk. */
  backups: string[];
  /** Steps to do although they aren't due. */
  force?: StepName[];
  /** Steps whose numbers a person has looked at. They are done now, and whatever comes out is taken. */
  accept?: StepName[];
  signal?: AbortSignal;
  now?: () => Date;
  log?: (message: string) => void;
}

export interface StepReport {
  step: StepName;
  state: "done" | "failed" | "doubted" | "stopped";
  counts: Record<string, number>;
  error: string | null;
  milliseconds: number;
}

export interface UpkeepReport {
  state: "done" | "failed" | "stopped";
  steps: StepReport[];
}

/**
 * Does everything that is due, one step after the other, until nothing is left.
 * Only one run at a time works on a database. What a run has done is written
 * down as it goes, so the next one goes on wherever this one ends or is killed.
 */
export function runUpkeep(options: UpkeepOptions): Promise<UpkeepReport> {
  return withLock(options.sql, LOCK.upkeep, "Another upkeep is at work on this database.", () => work(options));
}

async function work(options: UpkeepOptions): Promise<UpkeepReport> {
  const { sql, sources, force = [], accept = [] } = options;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  const signal = options.signal ?? new AbortController().signal;
  await claimOrigin(sql, sources.origin);
  const backups = await Promise.all(options.backups.map((root) => backupFolder(sql, root)));
  const run = await beginRun(sql, now());
  const asked = new Set([...force, ...accept]);
  const endedAt = new Map<StepName, number>();
  const steps: StepReport[] = [];

  const next = async (): Promise<StepName | undefined> => {
    const states = await readSteps(sql);
    for (const state of states) {
      if (asked.has(state.step)) return state.step;
      const ended = endedAt.get(state.step);
      if (ended !== undefined && now().getTime() - ended < REST) continue;
      const due = await dueAt(sql, state, now());
      if (due && due <= now()) return state.step;
    }
    return undefined;
  };

  const end = async (state: UpkeepReport["state"]): Promise<UpkeepReport> => {
    await sql`update upkeep_runs set state = ${state}, finished_at = ${now()} where id = ${run} and state = 'running'`;
    return { state, steps };
  };

  while (!signal.aborted) {
    const step = await next();
    if (!step) return end(steps.some(({ state }) => state === "failed" || state === "doubted") ? "failed" : "done");
    // A lost connection loses the lock. Whoever took it since has marked this run as killed.
    const [still] = await sql<{ state: string }[]>`select state from upkeep_runs where id = ${run}`;
    if (still?.state !== "running") throw new Error("Another upkeep has taken over.");
    asked.delete(step);
    log(`${PLAN[step].title} ...`);
    const report = await doStep(step, { sql, sources, backups, now, signal, log, trust: accept.includes(step) }, run);
    steps.push(report);
    // Steam works in turns of half an hour, with as many of them as it takes.
    if (!IN_TURNS.includes(step) || report.state !== "done" || !report.counts.calls) endedAt.set(step, now().getTime());
    log(formatStructured({
      part: "upkeep",
      step: report.step,
      state: report.state,
      ms: Math.round(report.milliseconds),
      ...(Object.keys(report.counts).length > 0 ? { counts: report.counts } : {}),
      msg: describe(report),
    }));
    if (report.error?.startsWith(HANGS)) {
      // Its work still goes on somewhere in this program, so nothing else may start in it.
      return end("failed");
    }
  }
  return end("stopped");
}

const HANGS = "It took longer than";

async function doStep(step: StepName, context: Parameters<(typeof WORK)[StepName]>[0], run: number): Promise<StepReport> {
  const { sql, now } = context;
  const start = performance.now();
  const [row] = await sql<[{ id: number }]>`
    insert into upkeep_steps (run_id, step, state, started_at) values (${run}, ${step}, 'running', ${now()}) returning id`;
  let state: StepReport["state"] = "done";
  let error: string | null = null;
  let counts: Record<string, number> = {};
  try {
    const result = await inTime(WORK[step](context), PLAN[step].longest);
    counts = result.counts;
    if (result.stopped) state = "stopped";
  } catch (problem) {
    error = problem instanceof Error ? problem.message : String(problem);
    // Somebody does the same by hand right now. It is looked at again in the next run.
    if (problem instanceof LockTaken) state = "stopped";
    else if (context.signal.aborted && problem === context.signal.reason) [state, error] = ["stopped", null];
    else {
      state = problem instanceof Doubt ? "doubted" : "failed";
      reportServerError(problem, { part: "upkeep", job: step, code: state });
    }
  }
  await sql`
    update upkeep_steps set state = ${state}, finished_at = ${now()}, counts = ${sql.json(counts)}, error = ${error} where id = ${row.id}`;
  return { step, state, counts, error, milliseconds: performance.now() - start };
}

function inTime(result: Promise<StepResult>, longest: number): Promise<StepResult> {
  let timer: NodeJS.Timeout;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${HANGS} ${longest / HOUR} hours and was given up.`)), longest);
  });
  return Promise.race([result, tooLong]).finally(() => clearTimeout(timer));
}

/** The lock is ours, so whatever still says "running" was killed. */
async function beginRun(sql: Database, now: Date): Promise<number> {
  await sql`update upkeep_steps set state = 'killed', finished_at = ${now} where state = 'running'`;
  await sql`update upkeep_runs set state = 'killed', finished_at = ${now} where state = 'running'`;
  const [run] = await sql<[{ id: number }]>`insert into upkeep_runs (state, started_at) values ('running', ${now}) returning id`;
  return run.id;
}

export function describe({ step, state, counts, error, milliseconds }: StepReport): string {
  const numbers = Object.entries(counts).map(([what, many]) => `${many.toLocaleString("en")} ${what}`).join(", ");
  const time = milliseconds < 90_000 ? `${Math.round(milliseconds / 1000)} s` : `${(milliseconds / 60_000).toFixed(1)} min`;
  return `${PLAN[step].title}: ${state} after ${time}${numbers ? `, ${numbers}` : ""}${error ? `. ${error}` : ""}`;
}

/** For something that was done outside of a run. It stands at the last one, so that /health and the next run hear of it. */
export async function noteDoubt(sql: Database, step: StepName, error: string): Promise<void> {
  await sql`insert into upkeep_steps (run_id, step, state, started_at, finished_at, error) select max(id), ${step}, 'doubted', now(), now(), ${error} from upkeep_runs having max(id) is not null`;
}

/**
 * For a catalog that moves to another computer. What was done where it came from
 * says nothing about the new place: no backup is there yet, and nobody knows
 * whether upkeep runs. Without these notes /health isn't well until it does.
 * What each source has sent stays, in the notes of the sources.
 */
export const FORGET_RUNS = "truncate upkeep_runs, upkeep_steps;";

export const isStep = (name: string): name is StepName => (STEPS as readonly string[]).includes(name);
