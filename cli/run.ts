import { databaseUrl } from "../core/config.ts";
import { connect, type Database } from "../core/db/client.ts";
import { isStructured, type StructuredLog } from "../core/log.ts";
import { assertMigrated, migrate } from "../core/db/migrate.ts";

export interface CommandContext {
  sql: Database;
  /** Aborted by the first Ctrl+C. The command then ends at the next safe point. */
  signal: AbortSignal;
  log: (message: string) => void;
}

export function log(message: string): void {
  const isForPrograms = isStructured(message);
  // Somebody at a terminal reads the sentence in it.
  if (isForPrograms && !process.stdout.isTTY) console.log(message);
  else console.log(`${new Date().toTimeString().slice(0, 8)} ${isForPrograms ? (JSON.parse(message) as StructuredLog).msg : message}`);
}

interface CommandOptions {
  /** Another database than the one that the settings name. */
  url?: string;
  /**
   * Applies new migrations first. Only commands that bring a catalog up to date
   * do that. All others stop, because an unfinished migration of some branch
   * could never be taken out of the real database again.
   */
  migrates?: boolean;
}

/**
 * Runs a command on an up-to-date database and ends the process when it is
 * done. A command that scripts wait for can return an exit code of its own.
 */
export async function run(work: (context: CommandContext) => Promise<number | void>, options: CommandOptions = {}): Promise<never> {
  const stop = new AbortController();
  let stoppedAt = 0;
  process.on("SIGINT", () => {
    // One Ctrl+C arrives twice when npm started the command: from the terminal and from npm.
    if (stop.signal.aborted && performance.now() - stoppedAt < 1000) return;
    if (stop.signal.aborted) process.exit(130);
    stoppedAt = performance.now();
    log("Stopping at the next safe point. Press Ctrl+C again to stop at once.");
    stop.abort();
  });
  process.on("SIGTERM", () => stop.abort());
  let sql: Database | undefined;
  let code = 0;
  try {
    sql = connect(options.url ?? databaseUrl());
    if (options.migrates) for (const name of await migrate(sql)) log(`Applied migration ${name}`);
    else await assertMigrated(sql);
    code = (await work({ sql, signal: stop.signal, log })) ?? 0;
  } catch (error) {
    console.error(stop.signal.aborted && (error as Error).name === "AbortError" ? "Stopped before the end." : explain(error));
    code = 1;
  }
  await sql?.end({ timeout: 5 });
  // Requests that were given up may still be open, and nobody waits for them.
  process.exit(code);
}

function explain(error: unknown): string {
  if ((error as { code?: string } | null)?.code === "ECONNREFUSED") {
    return "The database is not running. Start it with: npm run db:up";
  }
  return error instanceof Error ? error.message : String(error);
}

/** Reads `--name=value` and `--name` arguments, and refuses ones the command doesn't know. */
export function readFlags<Name extends string>(known: readonly Name[]): Partial<Record<Name, string>> {
  const flags: Partial<Record<Name, string>> = {};
  for (const argument of process.argv.slice(2).filter((value) => value.startsWith("--"))) {
    const [name, value = ""] = argument.slice(2).split("=", 2) as [Name, string?];
    if (!known.includes(name)) {
      console.error(`Unknown option --${name}. This command knows: ${known.map((option) => `--${option}`).join(", ")}`);
      process.exit(2);
    }
    flags[name] = value;
  }
  return flags;
}

export function wholeNumber(name: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(value)) {
    console.error(`--${name} needs a whole number above zero.`);
    process.exit(2);
  }
  return Number(value);
}
