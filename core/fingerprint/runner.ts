import { mkdir, mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Database } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { writeBackup } from "./backup.ts";
import { type CallNote, describeLimits, noteCall, weekUsed } from "./calls.ts";
import { askClaude, type Effort, EFFORTS, type Reply } from "./claude.ts";
import { Gate, type Ticket } from "./gate.ts";
import { handIn } from "./hand-in.ts";
import { readList } from "./lists.ts";
import { askTwice } from "./start.ts";
import { type GameFacts, giveBack, type Places, takeGames } from "./work.ts";

const MINUTE = 60_000;
const LONGEST_CALL = 15 * MINUTE;
const BACKUP_EVERY = 30 * MINUTE;
const REPORT_EVERY = 10 * MINUTE;
/** A game that didn't work out is left for so long. */
const LEFT_AFTER_FAILURE = 10 * MINUTE;
const LEFT_AFTER_REFUSAL = 180 * MINUTE;
/** Then it is left for good in this run. */
const MOST_TRIES = 4;

export interface Account {
  /** The folder with its sign-in. */
  folder: string;
  /** Used from then on, until the next one takes over. */
  from: Date;
  /** Calls that still run then are stopped. */
  until: Date;
  /** With so many points of the week used, no call starts before that time. The rest is for others. */
  pause?: { at: number; until: Date };
}

export interface Band extends Places {
  effort: Effort;
}

export interface RunnerSettings {
  claude: string;
  /** The file with the writer's instructions. */
  instructions: string;
  /** In the order of their times. */
  accounts: Account[];
  /** Which effort a game gets, by its place in the queue. */
  bands: Band[];
  calls: number;
  /** For how many of the best known games a second answer is wanted. Undefined leaves it as it is. */
  twice?: number;
  /** No call starts after this. */
  lastStart: Date;
  /** Whatever still runs then is stopped. */
  end: Date;
  /** The folder for the backups. */
  backups: string;
  /** How long to wait at the account's limit before one call tries again. */
  retryMinutes: number;
}

/** It can't run like this, and starting it again wouldn't help. */
export class CannotStart extends Error {}

export interface Surroundings {
  /** A connection of its own, to hold the lock. */
  guard: Database;
  signal: AbortSignal;
  log: (message: string) => void;
  clock?: () => Date;
  /** How often the clock is looked at. */
  tick?: number;
}

export interface Summary {
  stored: number;
  corrected: number;
  putAside: number;
  failed: number;
  stopped: number;
  tokens: number;
  dollars: number;
}

interface Work {
  game: GameFacts;
  writer: string;
  effort: Effort;
}

/** `xhigh` or `xhigh:5000,high`: the first 5,000 games with the most effort, and the rest with less. */
export function readBands(text: string): Band[] {
  let from = 1;
  const known = new RegExp(`^(${EFFORTS.join("|")})(?::([1-9]\\d*))?$`);
  const parts = text.split(",");
  return parts.map((part, index) => {
    const [, effort, upTo] = known.exec(part) ?? [];
    const last = index === parts.length - 1;
    if (!effort || (upTo === undefined && !last) || (upTo !== undefined && Number(upTo) < from)) {
      throw new Error(`"${text}" is not an effort. Write ${EFFORTS.join(", ")}, or a split by rank such as xhigh:5000,high.`);
    }
    const band = { effort: effort as Effort, from, to: upTo === undefined ? null : Number(upTo) };
    from = Number(upTo) + 1;
    return band;
  });
}

/** The account for a call that starts now. */
export function accountAt(accounts: Account[], now: Date): Account | null {
  return accounts.findLast((account) => account.from <= now && now < account.until) ?? null;
}

/**
 * Keeps writers going until the end: each game in a call of its own, and every
 * answer through the same checks as anybody else's. Whatever stops it, the
 * games in work go back or come up again at the next start.
 */
export async function runWriters(sql: Database, settings: RunnerSettings, surroundings: Surroundings): Promise<Summary> {
  const { guard, signal, log, clock = () => new Date(), tick = 1000 } = surroundings;
  const { accounts, bands, calls, lastStart, end, backups } = settings;
  const summary: Summary = { stored: 0, corrected: 0, putAside: 0, failed: 0, stopped: 0, tokens: 0, dollars: 0 };
  const isMine = async () => (await guard<{ held: boolean }[]>`select pg_try_advisory_lock(${LOCK.writers}) as held`)[0]!.held;
  const prepare = async (): Promise<string> => {
    const list = await readList(sql);
    if (!(await readFile(settings.instructions, "utf8")).includes(`"${list.version}"`)) {
      throw new Error(`The instructions are not for version ${list.version}, which is in place. Put their list in place first, or take the right instructions.`);
    }
    await mkdir(backups, { recursive: true });
    if (!(await isMine())) throw new Error("The writers are already running on this database. Nothing was started.");
    if (settings.twice !== undefined) await askTwice(sql, list.version, settings.twice);
    return list.version;
  };
  const version = await prepare().catch((error: Error) => {
    throw isPassing(error) ? error : new CannotStart(error.message);
  });

  const folder = await mkdtemp(join(tmpdir(), "goodplay-writers-"));
  const gates = new Map(accounts.map((account) => [account, new Gate(settings.retryMinutes * MINUTE)]));
  const running = new Set<{ account: Account; startedAt: Date; controller: AbortController }>();
  const aside = new Map<number, { tries: number; until: Date }>();
  let limits: Record<string, number> = {};
  let takenOver = false;

  const isOver = () => signal.aborted || takenOver || clock() >= end;
  const mayStart = () => !isOver() && clock() < lastStart;
  /** Waits a while, and less when the end comes. */
  const rest = async (ticks: number) => {
    for (let waited = 0; waited < ticks && mayStart(); waited += 1) await sleep(tick);
  };

  /** Goes on trying while the database is away or busy. An answer in hand is worth waiting for. */
  const insist = async <T>(work: () => Promise<T>): Promise<T> => {
    for (let failures = 1; ; failures += 1) {
      try {
        return await work();
      } catch (error) {
        if (!isPassing(error) || (isOver() && failures > 5)) throw error;
        if (failures % 10 === 1) log(`The database doesn't answer (${(error as Error).message}). Trying again.`);
        await sleep(tick * (isOver() ? 1 : 5));
      }
    }
  };

  const take = async (slot: number): Promise<Work | "later" | "nothing"> => {
    const now = clock();
    type Aside = { tries: number; until: Date };
    let othersAtWork = false;
    // When nothing else is left, the games that were put aside don't have to wait any longer.
    for (const isLeft of [(one: Aside) => one.until > now, (one: Aside) => one.tries >= MOST_TRIES]) {
      for (const band of bands) {
        // The name says how an answer was made, so that it can be told later.
        const writer = `${band.effort}-${slot}`;
        const leave = [...aside].filter(([, one]) => isLeft(one)).map(([game]) => game);
        const { games: [game], next } = await takeGames(sql, { writer, count: 1, version, places: band, leave, now });
        const since = game && aside.get(game.id);
        if (game && !(since && isLeft(since))) return { game, writer, effort: band.effort };
        // Somebody else put it aside while the database was asked.
        if (game) await giveBack(sql, { writer, version, game: game.id, now });
        othersAtWork ||= next !== null || game !== undefined;
      }
    }
    return othersAtWork ? "later" : "nothing";
  };

  const putAside = (game: GameFacts, milliseconds: number) => {
    const tries = (aside.get(game.id)?.tries ?? 0) + 1;
    aside.set(game.id, { tries, until: new Date(clock().getTime() + milliseconds) });
  };

  const ask = async (account: Account, effort: Effort, prompt: string): Promise<{ reply: Reply; seconds: number }> => {
    const one = { account, startedAt: clock(), controller: new AbortController() };
    running.add(one);
    try {
      const reply = await askClaude({ claude: settings.claude, account: account.folder, effort, instructions: settings.instructions, prompt, folder, signal: one.controller.signal });
      return { reply, seconds: Math.round((clock().getTime() - one.startedAt.getTime()) / 1000) };
    } finally {
      running.delete(one);
    }
  };

  const shouldPause = ({ pause }: Account, used: Record<string, number> | undefined) => {
    const points = weekUsed(used);
    return pause !== undefined && points !== null && points >= pause.at && clock() < pause.until;
  };

  const note = async (call: Omit<CallNote, "version" | "at">) => {
    // The answer is safe by then, and a missing number must not cost anything.
    await insist(() => noteCall(sql, { ...call, version, at: clock() })).catch((error: Error) => log(`A call wasn't noted: ${error.message}`));
  };

  /** Judges one game: an answer, and a second try with the reasons when the first is refused. */
  const judge = async ({ game, writer, effort }: Work, gate: Gate, account: Account, ticket: Ticket): Promise<void> => {
    const name = `${writer} ${game.id} ${game.name}`;
    let prompt = describeTask(game);
    for (const isCorrection of [false, true]) {
      const { reply, seconds } = await ask(account, effort, prompt);
      const call = { game: game.id, effort, seconds, account: accounts.indexOf(account) + 1 };
      if (reply.kind !== "answer") await note({ ...call, outcome: reply.kind });
      if (reply.kind === "stopped") {
        gate.leave(ticket);
        summary.stopped += 1;
        log(`${name}: stopped after ${seconds} s, and the game goes back`);
        return;
      }
      if (reply.kind === "limit") {
        log(`${name}: the account is at its limit (${reply.message}). Next try at ${time(gate.limited(ticket, clock()))}`);
        return;
      }
      if (reply.kind === "failed") {
        summary.failed += 1;
        putAside(game, LEFT_AFTER_FAILURE);
        const again = gate.failed(ticket, clock());
        log(`${name}: failed after ${seconds} s (${reply.message})${again ? `. Next call at ${time(again)}` : ""}`);
        return;
      }
      limits = reply.limits?.used ?? limits;
      summary.tokens += reply.usage.written;
      summary.dollars += reply.usage.dollars;
      if (reply.limits?.paidExtra) {
        log(`The plan of this account is used up, and calls would be paid for on top. Next try at ${time(gate.limited(ticket, clock(), reply.limits.resetsAt))}`);
      } else if (shouldPause(account, reply.limits?.used)) {
        if (gate.pause(ticket, account.pause!.until)) {
          log(`The account has used ${weekUsed(reply.limits!.used)}% of the week. No new calls until ${time(account.pause!.until)}, so that others can go on`);
        }
      } else gate.worked(ticket);

      const results = await insist(() => handIn(sql, { writer, text: reply.text, now: clock() }));
      const taken = results.find((entry) => entry.result !== "refused");
      await note({ ...call, outcome: taken ? "stored" : "refused", tokens: reply.usage.written, ...(reply.limits ? { limits: reply.limits.used } : {}) });
      if (taken) {
        summary.stored += 1;
        if (isCorrection) summary.corrected += 1;
        log(`${name}: stored after ${seconds} s, ${reply.usage.written} tokens${isCorrection ? ", corrected" : ""}${taken.leftOut.length > 0 ? `. Left out: ${taken.leftOut.join(" ")}` : ""}`);
        return;
      }
      const problems = results.flatMap((entry) => entry.problems);
      log(`${name}: refused after ${seconds} s${isCorrection ? " again, left for later" : ""}: ${problems.slice(0, 5).join(" ")}`);
      if (isCorrection) {
        summary.putAside += 1;
        putAside(game, LEFT_AFTER_REFUSAL);
        return;
      }
      // The correction is a call like any other, also for the clock and the limits.
      const next = mayStart() ? accountAt(accounts, clock()) : null;
      const nextTicket = next && gates.get(next)!.enter(clock());
      if (!next || !nextTicket) return;
      [account, gate, ticket] = [next, gates.get(next)!, nextTicket];
      prompt = describeCorrection(game, reply.text, problems);
    }
  };

  const slot = async (number: number): Promise<void> => {
    while (mayStart()) {
      const account = accountAt(accounts, clock());
      const gate = account && gates.get(account)!;
      const ticket = gate?.enter(clock());
      if (!account || !gate || !ticket) {
        await rest(1);
        continue;
      }
      let work: Work | null = null;
      try {
        const taken = await insist(() => take(number));
        if (typeof taken === "string") {
          gate.leave(ticket);
          if (taken === "nothing") return;
          await rest(15);
          continue;
        }
        work = taken;
        await judge(work, gate, account, ticket);
      } catch (error) {
        // One game must never end the run for all others.
        gate.leave(ticket);
        summary.failed += 1;
        if (work) putAside(work.game, LEFT_AFTER_FAILURE);
        log(`${work ? `${work.writer} ${work.game.id} ${work.game.name}` : `Slot ${number}`}: ${(error as Error).message}`);
        await rest(10);
      } finally {
        // Without effect on a game that has its answer.
        if (work) await insist(() => giveBack(sql, { writer: work!.writer, version, game: work!.game.id, now: clock() })).catch((error: Error) => log(error.message));
      }
    }
  };

  const watch = setInterval(() => {
    const now = clock();
    for (const { account, startedAt, controller } of running) {
      if (isOver() || now >= account.until) controller.abort();
      else if (now.getTime() - startedAt.getTime() > LONGEST_CALL) controller.abort(new Error(`no answer in ${LONGEST_CALL / MINUTE} minutes`));
    }
  }, tick);

  const saveNow = async () => {
    try {
      const path = join(backups, `fingerprints-${clock().toISOString().slice(0, 19).replaceAll(":", "-")}.jsonl.gz`);
      const { answers } = await writeBackup(sql, path);
      log(`Backup: ${answers} answers in ${path}`);
    } catch (error) {
      log(`The backup failed: ${(error as Error).message}`);
    }
  };
  const over = new AbortController();
  const every = async (milliseconds: number, last: Date, work: () => Promise<void>) => {
    for (let next = last.getTime() + milliseconds; !over.signal.aborted; await sleep(tick)) {
      if (clock().getTime() < next) continue;
      next = clock().getTime() + milliseconds;
      await work();
    }
  };
  const report = async () => {
    const full = Object.keys(limits).length === 0 ? "" : ` The account has used ${describeLimits(limits)}.`;
    log(`Since the start: ${describeSummary(summary)}. ${running.size} calls are running.${full}`);
  };
  const stayAlone = async () => {
    // Asking again takes the lock back after the database was away.
    if (await isMine().catch(() => true)) return;
    takenOver = true;
    log("Another run has taken over. This one ends.");
  };
  const beside = [
    every(BACKUP_EVERY, await newestBackup(backups), saveNow),
    every(REPORT_EVERY, clock(), report),
    every(MINUTE, clock(), stayAlone),
  ];

  log(`Version ${version}: ${calls} calls at once, no start after ${time(lastStart)}, end at ${time(end)}.`);
  try {
    await Promise.all(Array.from({ length: calls }, (_, index) => slot(index + 1)));
  } finally {
    over.abort();
    clearInterval(watch);
    await Promise.all(beside);
    if (summary.stored > 0) await saveNow();
    await rm(folder, { recursive: true, force: true });
    await guard`select pg_advisory_unlock_all()`.catch(() => {});
  }
  const why = signal.aborted ? "It was stopped" : takenOver ? "Another run goes on" : clock() >= lastStart ? "The time is over" : "Nothing is left";
  log(`${why}. ${describeSummary(summary)}.`);
  return summary;
}

export function describeSummary({ stored, corrected, putAside, failed, stopped, tokens, dollars }: Summary): string {
  return `${stored} answers stored (${corrected} after a correction), ${putAside} times a game was left for later, ${failed} calls failed, ${stopped} were stopped, ${tokens} tokens written, ${dollars.toFixed(2)} dollars at list price`;
}

/** The task in the words that the list was tried with. */
export function describeTask({ id, otherNames, otherForms, ...facts }: GameFacts): string {
  const known = Object.entries({ game: id, ...facts, also_called: otherNames, same_game_as: otherForms })
    .filter(([, value]) => value !== null && !(Array.isArray(value) && value.length === 0));
  return `The catalog's facts:\n${JSON.stringify(Object.fromEntries(known))}\n\nWrite the fingerprint as one JSON object.`;
}

function describeCorrection(game: GameFacts, answer: string, problems: string[]): string {
  return `${describeTask(game)}

This answer was refused:
${answer}

These are all the reasons:
${problems.map((problem) => `- ${problem}`).join("\n")}

Correct exactly that, keep the rest as it is, and write the whole fingerprint again as one JSON object.`;
}

/** What goes away by itself: the server restarts, is full, or somebody holds a table for long. */
function isPassing(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code ?? "";
  return /^(08|40|53|55|57)...$|^25P03$|^CONNECT|^ECONN|^EPIPE$|^ETIMEDOUT$/.test(code);
}

async function newestBackup(folder: string): Promise<Date> {
  const files = (await readdir(folder)).filter((file) => file.endsWith(".jsonl.gz"));
  const times = await Promise.all(files.map(async (file) => (await stat(join(folder, file))).mtimeMs));
  return new Date(Math.max(0, ...times));
}

const time = (date: Date) => date.toTimeString().slice(0, 8);
