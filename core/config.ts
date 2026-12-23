import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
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
  const named = hasSecret("DATABASE_URL", env) ? readSecret("DATABASE_URL", env) : null;
  if (env.GOODPLAY_DATABASE) return withDatabase(named ?? LOCAL_SERVER, env.GOODPLAY_DATABASE);
  if (named) return named;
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

/** The address that people know, such as "https://goodplay.example". Null on this computer, where any local address will do. */
export function homeAddress(env: NodeJS.ProcessEnv = (loadEnv(), process.env)): string | null {
  const address = env.GOODPLAY_URL?.trim();
  if (!address) return null;
  const { origin, protocol, hostname } = new URL(address);
  if (protocol === "https:") return origin;
  if (isLocal(hostname)) return null;
  throw new Error("GOODPLAY_URL has to start with https:// so that nobody on the way can read along.");
}

export const isLocal = (hostname: string) => hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";

/** Who runs a public site, and who works for them. The law wants to know. */
export interface Owner {
  name: string;
  /** Street, town and country. */
  address: string[];
  mail: string;
  /** The companies whose server and whose mail service this is. */
  hostedBy: string;
  mailedBy: string;
}

/** Null while anything is missing, because half of it helps nobody. */
export function readOwner(env: NodeJS.ProcessEnv = (loadEnv(), process.env)): Owner | null {
  const [name, address, mail, hostedBy, mailedBy] = ["OWNER_NAME", "OWNER_ADDRESS", "OWNER_MAIL", "HOSTED_BY", "MAILED_BY"].map((part) => env[`GOODPLAY_${part}`]?.trim());
  if (!name || !address || !mail || !hostedBy || !mailedBy) return null;
  return { name, address: address.split(",").map((line) => line.trim()), mail, hostedBy, mailedBy };
}

/** Where the covers and wide pictures lie that somebody has asked for. All of them can be fetched again. */
export const picturesFolder = (env: NodeJS.ProcessEnv = (loadEnv(), process.env)): string => resolve(env.GOODPLAY_PICTURES || "pictures");

/** Bytes that they may take. A game has 0.6 MB of them in all their sizes. */
export function picturesLimit(env: NodeJS.ProcessEnv = (loadEnv(), process.env)): number {
  const said = env.GOODPLAY_PICTURES_GB?.trim() || String(PICTURES_GB);
  if (!(Number(said) > 0)) throw new Error("GOODPLAY_PICTURES_GB has to be a number of gigabytes above 0.");
  return Number(said) * 1e9;
}
const PICTURES_GB = 5;

/** The file of a secret: the one that `<name>_FILE` names, or on a server the one of that name in the folder of all secrets. */
function fileOf(name: string, env: NodeJS.ProcessEnv): string | undefined {
  if (env[`${name}_FILE`]) return env[`${name}_FILE`];
  const file = env.GOODPLAY_SECRETS && join(env.GOODPLAY_SECRETS, name.toLowerCase());
  return file && existsSync(file) ? file : undefined;
}

export const hasSecret = (name: string, env: NodeJS.ProcessEnv = process.env): boolean => Boolean(env[name]?.trim() || fileOf(name, env));

/**
 * A secret from its variable, or from its file.
 * Errors name the variable and never the value or where it is kept.
 */
export function readSecret(name: string, env: NodeJS.ProcessEnv = process.env): string {
  const direct = env[name]?.trim();
  if (direct) return direct;
  const file = fileOf(name, env);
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
