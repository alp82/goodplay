import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { connect, type Database, dropDatabase, recreateDatabase, withDatabase } from "../../core/db/client.ts";
import { migrate } from "../../core/db/migrate.ts";
import { giveRights, SITE } from "../../core/db/rights.ts";
import { loadMadeUpCatalog } from "../../made-up/load.ts";
import { newName } from "./leftovers.ts";
import { TEST_SERVER } from "./server.ts";

/** Without this a stopped server looks like a fault in the test. */
export const reach = <T>(asked: Promise<T>): Promise<T> => asked.catch((error: { code?: string }) => {
  throw error.code === "ECONNREFUSED" ? new Error("The database for tests is not running. Start it with: npm run db:test", { cause: error }) : error;
});

const READY = "goodplay_made_up_";
/** Other worktrees use theirs at the same time, so the last ones stay. Each takes 10 MB. */
const KEPT = 20;

/**
 * Makes a copy of the made-up catalog and gives its name. Whoever asks for it
 * drops it. Filling one takes seconds, so it happens once for each version of
 * the code that fills it.
 */
export async function copyMadeUpCatalog(server: string): Promise<string> {
  const [ready, name] = [READY + versionOfCatalog(), newName()];
  const admin = connect(server, { max: 1 });
  try {
    // Whoever comes first fills it, and the others wait here.
    await reach(admin`select pg_advisory_lock(hashtext(${ready}))`.execute());
    if ((await admin`select from pg_database where datname = ${ready}`).length === 0) await fill(server, admin, ready);
    await admin`create database ${admin(name)} template ${admin(ready)}`;
  } finally {
    await admin.end();
  }
  return name;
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
  return Object.assign(new URL(withDatabase(TEST_SERVER, database)), { username: SITE, password }).href;
}

async function fill(server: string, admin: Database, ready: string): Promise<void> {
  const making = newName();
  const sql = connect(await recreateDatabase(server, making), { max: 4 });
  try {
    await migrate(sql);
    await loadMadeUpCatalog(sql);
  } finally {
    await sql.end();
  }
  await admin`alter database ${admin(making)} rename to ${admin(ready)}`;
  await clearOld(server, admin);
}

async function clearOld(server: string, admin: Database): Promise<void> {
  const catalogs = await admin<{ name: string }[]>`select datname as name from pg_database where datname ~ ${`^${READY}[0-9a-f]+$`} order by oid desc offset ${KEPT}`;
  for (const { name } of catalogs) await dropDatabase(server, name);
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
