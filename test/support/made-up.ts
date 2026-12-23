import { createHash, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { connect, type Database, dropDatabase, recreateDatabase } from "../../core/db/client.ts";
import { migrate } from "../../core/db/migrate.ts";
import { loadMadeUpCatalog } from "../../made-up/load.ts";

/** With the time in it, so that what a stopped run left behind can be cleared away. */
export const newName = () => `goodplay_test_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
const LONGEST_RUN = 2 * 3600 * 1000;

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

async function fill(server: string, admin: Database, ready: string): Promise<void> {
  const making = `${ready}_making`;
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
  const names = async (pattern: string) => (await admin<{ name: string }[]>`select datname as name from pg_database where datname ~ ${pattern} order by oid desc`).map(({ name }) => name);
  const catalogs = (await names(`^${READY}[0-9a-f]+$`)).slice(KEPT);
  const left = (await names("^goodplay_test_[0-9a-z]+_[0-9a-f]+$")).filter((name) => Number.parseInt(name.split("_")[2]!, 36) < Date.now() - LONGEST_RUN);
  for (const name of [...catalogs, ...left]) await dropDatabase(server, name);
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
