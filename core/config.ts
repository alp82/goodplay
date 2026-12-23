import { existsSync, readFileSync } from "node:fs";
import { withDatabase } from "./db/client.ts";

let loaded = false;

/** Reads .env once. Variables that are already set win over the file. */
export function loadEnv(): void {
  if (loaded) return;
  loaded = true;
  if (existsSync(".env")) process.loadEnvFile(".env");
}

/** The server of compose.yaml, with the database that every server has. */
const LOCAL_SERVER = "postgres://goodplay:goodplay@127.0.0.1:15473/postgres";

/**
 * `GOODPLAY_DATABASE` picks another database on the same server, such as the
 * demo's. When neither is set, nothing is guessed: a second checkout of the
 * project would work on the real catalog, and nobody would notice.
 */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env === process.env) loadEnv();
  if (env.GOODPLAY_DATABASE) return withDatabase(env.DATABASE_URL || LOCAL_SERVER, env.GOODPLAY_DATABASE);
  if (env.DATABASE_URL) return env.DATABASE_URL;
  throw new Error("No database is named. Copy .env.example to .env, or set GOODPLAY_DATABASE, such as GOODPLAY_DATABASE=goodplay_demo.");
}

/** For whoever makes a database there: the demo and the speed measurements. */
export function databaseServer(): string {
  loadEnv();
  return withDatabase(process.env.DATABASE_URL || LOCAL_SERVER, "postgres");
}

export interface IgdbCredentials {
  clientId: string;
  clientSecret: string;
}

export function igdbCredentials(): IgdbCredentials {
  loadEnv();
  return { clientId: readSecret("IGDB_CLIENT_ID"), clientSecret: readSecret("IGDB_CLIENT_SECRET") };
}

/**
 * A secret from its variable, or from the file that `<name>_FILE` points to.
 * Errors name the variable and never the value or where it is kept.
 */
export function readSecret(name: string, env: NodeJS.ProcessEnv = process.env): string {
  const direct = env[name]?.trim();
  if (direct) return direct;
  const file = env[`${name}_FILE`];
  if (!file) {
    throw new Error(`${name} is not set. Copy .env.example to .env and fill in ${name}, or ${name}_FILE with the path of a file that holds it.`);
  }
  let value: string;
  try {
    value = readFileSync(file, "utf8").trim();
  } catch {
    throw new Error(`The file that ${name}_FILE points to can't be read.`);
  }
  if (!value) throw new Error(`The file that ${name}_FILE points to is empty.`);
  return value;
}
