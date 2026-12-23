import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll } from "vitest";
import { databaseUrl } from "../../core/config.ts";
import { connect, type Database, dropDatabase, recreateDatabase, withDatabase } from "../../core/db/client.ts";
import { migrate } from "../../core/db/migrate.ts";
import { giveRights, SITE } from "../../core/db/rights.ts";
import { loadMadeUpCatalog } from "../../made-up/load.ts";
import { newName } from "./leftovers.ts";

/** Without this a stopped server looks like a fault in the test. */
const reach = <T>(asked: Promise<T>): Promise<T> => asked.catch((error: { code?: string }) => {
  throw error.code === "ECONNREFUSED" ? new Error("The database for tests is not running. Start it with: npm run db:test", { cause: error }) : error;
});

/** Opens a database that is dropped when the file is done. */
function open(name: string): Database {
  // Asked now, because a test of pages puts its own database there.
  const server = databaseUrl();
  const sql = connect(withDatabase(server, name), { max: 4 });
  afterAll(async () => {
    await sql.end();
    await dropDatabase(server, name);
  });
  return sql;
}

/** An empty database of its own for one test file. */
export async function testDatabase(): Promise<Database> {
  const name = newName();
  await reach(recreateDatabase(databaseUrl(), name));
  const sql = open(name);
  await migrate(sql);
  return sql;
}

const READY = "goodplay_made_up_";
/** Other worktrees use theirs at the same time, so the last ones stay. Each takes 10 MB. */
const KEPT = 20;

/**
 * The made-up catalog, in a database of its own for one test file. Filling one
 * takes seconds, so it happens once for each version of the code that fills it,
 * and every file gets a copy.
 */
export async function madeUpDatabase(): Promise<Database> {
  const [ready, name] = [READY + versionOfCatalog(), newName()];
  const admin = connect(databaseUrl(), { max: 1 });
  try {
    // Whoever comes first fills it, and the others wait here.
    await reach(admin`select pg_advisory_lock(hashtext(${ready}))`.execute());
    if ((await admin`select from pg_database where datname = ${ready}`).length === 0) await fill(admin, ready);
    await admin`create database ${admin(name)} template ${admin(ready)}`;
  } finally {
    await admin.end();
  }
  return open(name);
}

async function fill(admin: Database, ready: string): Promise<void> {
  const making = newName();
  const sql = connect(await recreateDatabase(databaseUrl(), making), { max: 4 });
  try {
    await migrate(sql);
    await loadMadeUpCatalog(sql);
  } finally {
    await sql.end();
  }
  await admin`alter database ${admin(making)} rename to ${admin(ready)}`;
  await clearOld(admin);
}

async function clearOld(admin: Database): Promise<void> {
  const catalogs = await admin<{ name: string }[]>`select datname as name from pg_database where datname ~ ${`^${READY}[0-9a-f]+$`} order by oid desc offset ${KEPT}`;
  for (const { name } of catalogs) await dropDatabase(databaseUrl(), name);
}

/** Changes with the code, and with the day, because the newest games came out just now. */
function versionOfCatalog(): string {
  const hash = createHash("sha256").update(new Date().toISOString().slice(0, 10));
  for (const folder of ["core", "made-up"]) {
    for (const file of readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((path) => /\.(ts|sql)$/.test(path)).toSorted()) {
      hash.update(file).update(readFileSync(join(folder, file)));
    }
  }
  return hash.digest("hex").slice(0, 16);
}

/**
 * The address with which the public site would log in to this database. The
 * tests of the pages use it, so a page that lacks a right fails there and not
 * for its first visitor.
 */
export async function addressOfSite(sql: Database): Promise<string> {
  const database = sql.options.database!;
  const password = "goodplay";
  // The whole server has only one, and another file may be making it right now.
  await sql`create role ${sql(SITE)} login password ${sql.unsafe(`'${password}'`)}`.catch((error: { code?: string }) => {
    if (error.code !== "42710" && error.code !== "23505") throw error;
  });
  await sql`revoke all on database ${sql(database)} from public`;
  await sql`grant connect on database ${sql(database)} to ${sql(SITE)}`;
  await giveRights(sql);
  return Object.assign(new URL(withDatabase(databaseUrl(), database)), { username: SITE, password }).href;
}

/** Empties every table, so tests in a file don't depend on each other. */
export async function emptyDatabase(sql: Database): Promise<void> {
  await sql`
    truncate catalog_origin, terms, games, imports, steam_checks, steam_extras, score_models, wikidata_items, wikidata_lists,
      wikipedia_articles, wikipedia_lists,
      fingerprint_lists, fingerprint_refusals, steam_calls, upkeep_runs, audits
    restart identity cascade`;
}
