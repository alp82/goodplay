import { accessSync, constants, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { databaseUrl } from "../core/config.ts";
import { connect } from "../core/db/client.ts";
import { type Account, type Band, CannotStart, readBands, runWriters } from "../core/fingerprint/runner.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

/** Wrong settings. Starting again wouldn't help, so a supervisor should leave it. */
const WRONG_SETTINGS = 2;
const MOST_CALLS = 10;
/** The server allows 40 for all programs together, and the writers take turns anyway. */
const CONNECTIONS = 4;

const usage = `Keeps writers going without anybody watching: each game is one call of claude.

  node cli/writers.ts --account=<folder> --claude=<program> --instructions=<writer.md> --backups=<folder>
                      --effort=<effort> --last-start=<time> --end=<time> [options]

  --account=<folder>         The CLAUDE_CONFIG_DIR of the account that pays
  --next-account=<folder>    The account that takes over, with both of these:
  --switch-at=<time>           from then on calls start on the next account
  --stop-old-at=<time>         calls that still run on the first one are stopped, and their games go back
  --pause-at=85              With so many percent of the next account's week used, no call starts ...
  --pause-until=<time>         ... before this time, so that others can use the rest. Open calls finish.
  --effort=high              low, medium, high, xhigh, or a split by rank such as xhigh:5000,high
  --calls=10                 How many at once, at most ${MOST_CALLS}
  --twice=500                For how many of the best known games a second answer is wanted
  --retry-minutes=5          How long to wait at the account's limit before one call tries again
  --last-start=<time>        No call starts after this
  --end=<time>               What still runs is stopped
  --check                    Only look at the settings

Times are local and carry their day: 2026-12-23T20:45. That way a restart after the end doesn't go on tomorrow.`;

if (process.argv.length < 3) stop(usage);
const flags = readFlags([
  "account", "next-account", "switch-at", "stop-old-at", "pause-at", "pause-until", "effort", "calls", "twice", "last-start", "end", "claude", "instructions", "backups", "retry-minutes", "check",
]);

const end = time("end");
const lastStart = time("last-start");
if (lastStart > end) stop("--last-start must not be after --end.");
const accounts = readAccounts();
const calls = wholeNumber("calls", flags.calls) ?? MOST_CALLS;
if (calls > MOST_CALLS) stop(`--calls can be ${MOST_CALLS} at most.`);
const twice = flags.twice === "0" ? 0 : wholeNumber("twice", flags.twice);
if (calls < 3 && twice) console.log("Note: With so few calls, second and third answers may wait until the end and stay open.");
const retryMinutes = wholeNumber("retry-minutes", flags["retry-minutes"]) ?? 5;
const claude = needed("claude");
try {
  accessSync(claude, constants.X_OK);
} catch {
  stop("--claude is not a program that can be started.");
}
const instructions = needed("instructions");
if (!existsSync(instructions)) stop("The file of --instructions is not there.");
const backups = needed("backups");
const bands = readEffort();

console.log(`Settings: ${accounts.length === 2 ? `the first account until ${flags["switch-at"]}, then the second${
  accounts[1]!.pause ? ` (from ${flags["pause-at"]}% of its week a pause until ${flags["pause-until"]})` : ""}, ` : ""}effort ${flags.effort}, ${calls} calls at once, ${
  twice === undefined ? "second answers as the list was started" : `a second answer for the first ${twice} games`}, last start ${flags["last-start"]}, end ${flags.end}.`);
if (flags.check !== undefined) process.exit(0);

await run(async ({ signal, log }) => {
  const sql = connect(databaseUrl(), { max: CONNECTIONS });
  const guard = connect(databaseUrl(), { max: 1 });
  try {
    await runWriters(sql, { claude, instructions, accounts, bands, calls, lastStart, end, backups, retryMinutes, ...(twice === undefined ? {} : { twice }) }, { guard, signal, log });
    return 0;
  } catch (error) {
    if (!(error instanceof CannotStart)) throw error;
    log(error.message);
    return WRONG_SETTINGS;
  } finally {
    await Promise.all([sql.end({ timeout: 5 }), guard.end({ timeout: 5 })]);
  }
});

function readAccounts(): Account[] {
  const first = folder("account");
  const change = ["next-account", "switch-at", "stop-old-at"] as const;
  const given = change.filter((name) => flags[name] !== undefined);
  const pause = readPause();
  if (given.length === 0 && pause) stop("--pause-at is for the account of --next-account. Nothing was started.");
  if (given.length === 0) return [{ folder: first, from: new Date(0), until: end }];
  if (given.length < change.length) stop(`${change.map((name) => `--${name}`).join(", ")} belong together.`);
  const [from, until] = [time("switch-at"), time("stop-old-at")];
  if (until < from) stop("--stop-old-at must not be before --switch-at.");
  return [{ folder: first, from: new Date(0), until }, { folder: folder("next-account"), from, until: end, ...(pause ? { pause } : {}) }];
}

function readPause(): Account["pause"] {
  if (flags["pause-at"] === undefined && flags["pause-until"] === undefined) return undefined;
  if (!flags["pause-at"] || !flags["pause-until"]) stop("--pause-at and --pause-until belong together.");
  const at = wholeNumber("pause-at", flags["pause-at"])!;
  return at > 100 ? stop("--pause-at is a percentage, 100 at most.") : { at, until: time("pause-until") };
}

/** Without the right folder, claude would take the account of whoever started this. */
function folder(name: "account" | "next-account"): string {
  const path = needed(name);
  if (!existsSync(path) || !statSync(path).isDirectory() || !existsSync(join(path, ".credentials.json"))) {
    stop(`--${name} is not a folder with a sign-in. Nothing was started.`);
  }
  return path;
}

function readEffort(): Band[] {
  try {
    return readBands(flags.effort || stop("--effort is missing. Nothing was started."));
  } catch (error) {
    return stop((error as Error).message);
  }
}

function needed(name: "account" | "next-account" | "claude" | "instructions" | "backups"): string {
  return flags[name] ? resolve(flags[name]) : stop(`--${name} is missing. Nothing was started.`);
}

function time(name: "end" | "last-start" | "switch-at" | "stop-old-at" | "pause-until"): Date {
  const text = flags[name];
  const date = new Date(text && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(text) ? text : Number.NaN);
  return Number.isNaN(date.getTime()) ? stop(`--${name} needs a day and a time, such as 2026-12-23T20:45.`) : date;
}

function stop(message: string): never {
  console.error(message);
  process.exit(WRONG_SETTINGS);
}
