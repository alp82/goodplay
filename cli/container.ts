import { spawn } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { databaseUrl } from "../core/config.ts";
import { reportServerError } from "../core/errors.ts";
import { connect, FOR_PAGES, isPassing } from "../core/db/client.ts";
import { pendingMigrations } from "../core/db/migrate.ts";
import { bringUpToDate, keepFresh } from "../core/upkeep/index.ts";
import { log } from "./run.ts";
import { watch } from "./visitors.ts";

/**
 * What a container on a server does. One image is both parts, and GOODPLAY_PART
 * says which one: "upkeep" makes a backup, migrates and then keeps the catalog
 * fresh, and "site" waits for that and then answers visitors. So the site never
 * needs the rights that a migration has, and when one fails, neither of the two
 * new containers is ever well and both old ones stay. docs/going-online.md has
 * the steps.
 */

/** It is there while this container is well. The image looks for it, and the proxy sends visitors only to a container that is. */
const WELL = join(tmpdir(), "well");
const isWell = (yes: boolean) => (yes ? writeFileSync(WELL, "") : rmSync(WELL, { force: true }));

/** Until everybody has noticed that this container leaves: the image looks every two seconds and twice, and then the proxy needs a moment. Visitors who come meanwhile still get their page. */
const LEAVES_AFTER = 10_000;
/** A database that isn't there for so long isn't being started. The pages say so themselves, and come back with it. */
const WAITS_FOR_DATABASE = 30_000;
/** A step that doesn't come to a safe point is killed, and goes on in the next run. */
const STOPS_WITHIN = 60_000;

const stop = new AbortController();
const { signal } = stop;

const pause = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
const program = (...args: string[]) => spawn(process.execPath, args, { stdio: "inherit" });

async function site(): Promise<number> {
  const isRestart = hadVisitors();
  // Let the worker warm up on time even while the database is away.
  const warm = Promise.withResolvers<void>();
  const migrated = untilMigrated(isRestart, warm.resolve);
  await Promise.race([warm.promise, migrated]);
  if (signal.aborted) return 0;
  const server = program("cli/serve.ts");
  const end = new Promise<number>((resolve) => server.once("exit", (code) => resolve(code ?? 1)));
  let hasVisitors = false;
  signal.addEventListener("abort", () => {
    isWell(false);
    setTimeout(() => server.kill("SIGTERM"), hasVisitors ? LEAVES_AFTER : 0);
  });
  void migrated.then(() => watch({
    signal, isRestart, log, pause,
    // Outside the line for pages. Whether the catalog is well says /health, and another container wouldn't mend that.
    answers: () => answers("/live"),
    hasRead: () => answers("/ready"),
    isWell: (yes) => {
      isWell(yes);
      if (yes && !hasVisitors) noteVisitors();
      hasVisitors ||= yes;
    },
  })).catch(() => {
    log("The site checks stopped. Restarting the container.");
    server.kill("SIGTERM");
  });
  return end;
}

/**
 * Which container had visitors last, by its name. Docker gives every new one
 * another name, and the same one keeps it when the server restarts. It stands
 * in a file that stays, beside the shared ones.
 */
const LAST = process.env.GOODPLAY_LAST_CONTAINER;
function hadVisitors(): boolean {
  try {
    return LAST !== undefined && readFileSync(LAST, "utf8") === hostname();
  } catch {
    return false;
  }
}
function noteVisitors(): void {
  try {
    if (LAST) writeFileSync(LAST, hostname());
  } catch (error) {
    // Then the next restart has to confirm its migrations like a new version.
    log(`This container can't be noted: ${(error as { code?: string }).code}.`);
  }
}

export async function answers(path: string): Promise<boolean> {
  try {
    const answer = await fetch(`http://127.0.0.1:${process.env.PORT ?? 15470}${path}`, { signal: AbortSignal.timeout(10_000) });
    await answer.text();
    return answer.ok;
  } catch {
    return false;
  }
}

/** A site that is newer than its database would fail page by page. */
export async function untilMigrated(isRestart: boolean, warm: () => void): Promise<void> {
  // The same short retry interval as the pages. Otherwise the next try can come twenty seconds late.
  const sql = connect(databaseUrl(), { max: 1, patience: FOR_PAGES });
  const start = performance.now();
  let said = "";
  while (!signal.aborted) {
    let why: string;
    try {
      const pending = await pendingMigrations(sql);
      if (pending.length === 0) break;
      why = `Upkeep hasn't brought the database up to date yet: ${pending.join(", ")}.`;
    } catch (error) {
      if (isPassing(error) && performance.now() - start >= WAITS_FOR_DATABASE) {
        warm();
        if (isRestart) break;
      }
      why = `The database doesn't let the site in yet: ${(error as { code?: string }).code ?? (error as Error).name}.`;
    }
    if (why !== said) log(`${why} The site waits.`);
    said = why;
    await pause(1_000);
  }
  await sql.end({ timeout: 5 });
}

async function upkeep(): Promise<number> {
  const url = databaseUrl();
  const sql = connect(url, { max: 1 });
  let hasBegun = false;
  try {
    await keepFresh({
      url, signal, log,
      ready: () => {
        hasBegun = true;
        isWell(true);
      },
      upkeep: async (soon) => void (await ended(program("cli/upkeep.ts"), soon)),
      backUp: async () => (await ended(program("cli/upkeep.ts", "backup", "--for-next-version"), signal)) === 0,
      begin: (hasBackup) => bringUpToDate(sql, { hasBackup, now: new Date(), log }),
    });
    return 0;
  } catch (error) {
    if (signal.aborted) return 0;
    reportServerError(error, { part: "upkeep", job: "startup" });
    if (hasBegun) throw error;
    log(`${error instanceof Error ? error.message : String(error)}\nNothing was changed, and this version doesn't start. If there is one before it, that one goes on.`);
    // Ending would only start it again, and each try would keep the one before from its work.
    const alive = setInterval(() => {}, 60_000);
    await new Promise((resolve) => signal.addEventListener("abort", resolve));
    clearInterval(alive);
    return 0;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function ended(child: ReturnType<typeof program>, soon: AbortSignal): Promise<number> {
  return new Promise((resolve) => {
    let timer: NodeJS.Timeout | undefined;
    const end = () => {
      child.kill("SIGTERM");
      timer = setTimeout(() => child.kill("SIGKILL"), STOPS_WITHIN);
    };
    child.once("exit", (code) => {
      clearTimeout(timer);
      soon.removeEventListener("abort", end);
      resolve(code ?? 1);
    });
    if (soon.aborted) end();
    else soon.addEventListener("abort", end, { once: true });
  });
}

if (import.meta.main) {
  for (const name of ["SIGINT", "SIGTERM"] as const) process.on(name, () => stop.abort());
  isWell(false);
  const parts: Record<string, () => Promise<number>> = { site, upkeep };
  const part = parts[process.env.GOODPLAY_PART ?? ""];
  if (!part) {
    console.error("GOODPLAY_PART has to be \"site\" or \"upkeep\". docs/going-online.md has the steps.");
    process.exit(2);
  }
  if (process.env.SOURCE_COMMIT) log(`This is ${process.env.GOODPLAY_PART} at ${process.env.SOURCE_COMMIT.slice(0, 7)}.`);
  process.exit(await part());
}
