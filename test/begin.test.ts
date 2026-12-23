import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { BEGUN, clearAside, clearForgotten, isJustPutIn, JUST_PUT_IN, replacedName, writeDailyBackup } from "../core/backup/index.ts";
import { databaseUrl } from "../core/config.ts";
import { connect, type Database, dropDatabase, recreateDatabase, withDatabase } from "../core/db/client.ts";
import { pendingMigrations } from "../core/db/migrate.ts";
import { bringUpToDate } from "../core/upkeep/index.ts";
import { newName } from "./support/leftovers.ts";

const NOW = new Date("2026-12-23T03:00:00Z");
const later = (days: number) => new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000);
/** What the account backup of today reads came after this, so it is a copy of an older version for it. */
const LAST_THERE = "007_sides_and_wide_art.sql";

/** A database as an older version has left it. */
async function olderDatabase(name = newName()): Promise<{ sql: Database; name: string; said: string[]; log: (line: string) => void }> {
  await recreateDatabase(databaseUrl(), name);
  const sql = connect(withDatabase(databaseUrl(), name), { max: 2 });
  onTestFinished(async () => {
    await sql.end();
    await dropDatabase(databaseUrl(), name);
  });
  await sql`create table migrations (name text primary key, applied_at timestamptz not null default now())`;
  for (const file of (await pendingMigrations(sql)).filter((one) => one <= LAST_THERE)) {
    await sql.unsafe(await readFile(join(import.meta.dirname, "../core/db/migrations", file), "utf8"));
    await sql`insert into migrations (name) values (${file})`;
  }
  const said: string[] = [];
  return { sql, name, said, log: (line) => said.push(line) };
}
/** Postgres cuts a name after 63 letters, and these get something at the end. */
const shortName = () => newName().replace(/_[0-9a-f]{8}_[0-9a-z]+_/, "_");
const asides = async (sql: Database) => (await sql<{ name: string }[]>`select nspname as name from pg_namespace where nspname like 'before%'`).map(({ name }) => name);

test("a copy that lacks a migration which the backup needs is migrated at once", async () => {
  const { sql, name, log, said } = await olderDatabase();
  const folder = await mkdtemp(join(tmpdir(), "goodplay-begin-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  await expect(writeDailyBackup(sql, folder, { now: NOW }), "Otherwise this test shows nothing").rejects.toThrow("accounts");
  await sql`comment on database ${sql(name)} is ${sql.unsafe(`'${JUST_PUT_IN}'`)}`;
  await bringUpToDate(sql, { hasBackup: false, now: NOW, log });
  expect(await pendingMigrations(sql)).toEqual([]);
  expect(said).toContain("Applied migration 008_accounts.sql");
  expect(await asides(sql), "The file that the copy came from is its backup").toEqual([]);
  expect(await isJustPutIn(sql), "Only the first start is so quick").toBe(false);
  await writeDailyBackup(sql, folder, { now: NOW });
  expect(await readdir(folder)).toEqual([]);
});

test("when nobody has handed over, the tables stay as they were beside the migrated ones, for a week", async () => {
  const { sql, log, said } = await olderDatabase();
  await sql`insert into fingerprint_lists (version, definition, started_at) values ('one', '{}', ${NOW})`;
  await bringUpToDate(sql, { hasBackup: false, now: NOW, log });
  expect(await pendingMigrations(sql)).toEqual([]);
  expect(await asides(sql)).toEqual(["before_2026_12_23_03_00_00"]);
  expect(said[0]).toContain("before_2026_12_23_03_00_00 for a week");
  expect(await sql`select version, started_at from before_2026_12_23_03_00_00.fingerprint_lists`).toEqual([{ version: "one", started_at: NOW }]);
  expect(await sql`select has_schema_privilege('public', 'before_2026_12_23_03_00_00', 'usage') as anybody`).toEqual([{ anybody: false }]);
  expect(await clearAside(sql, later(6))).toEqual([]);
  expect(await clearAside(sql, later(8))).toEqual(["before_2026_12_23_03_00_00"]);
  expect(await asides(sql)).toEqual([]);
});

test("nothing is put aside after a backup, or when nothing has to be migrated, or when all is empty", async () => {
  const { sql, log } = await olderDatabase();
  await bringUpToDate(sql, { hasBackup: true, now: NOW, log });
  await bringUpToDate(sql, { hasBackup: false, now: NOW, log });
  expect(await asides(sql)).toEqual([]);
});

test("each database that was replaced goes after its own week, and no other one does", async () => {
  const { sql, name } = await olderDatabase(shortName());
  const [first, second, ofSomebody] = [replacedName(name, NOW), replacedName(name, later(3)), `${name}_before_noon`];
  for (const one of [first, second, ofSomebody]) {
    await recreateDatabase(databaseUrl(), one);
    onTestFinished(() => dropDatabase(databaseUrl(), one));
  }
  expect(await clearAside(sql, later(6.9))).toEqual([]);
  expect(await clearAside(sql, later(8))).toEqual([first]);
  expect(await clearAside(sql, later(9.9))).toEqual([]);
  expect(await clearAside(sql, later(11))).toEqual([second]);
  await clearAside(sql, later(400));
  expect((await sql`select from pg_database where datname in (${name}, ${ofSomebody})`).length).toBe(2);
});

test("a copy that broke off goes after a day, and one that is on its way or says nothing stays", async () => {
  const { sql, name } = await olderDatabase(shortName());
  const next = `${name}_next`;
  await recreateDatabase(databaseUrl(), next);
  onTestFinished(() => dropDatabase(databaseUrl(), next));
  expect(await clearAside(sql, later(400))).toEqual([]);
  await sql`comment on database ${sql(next)} is ${sql.unsafe(`'${BEGUN}${NOW.toISOString()}'`)}`;
  expect(await clearAside(sql, later(0.9))).toEqual([]);
  expect(await clearAside(sql, later(1.1))).toEqual([next]);
});

test("accounts in a file that somebody has forgotten are gone before the 30 days are over", async () => {
  const folder = await mkdtemp(join(tmpdir(), "goodplay-forgotten-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  for (const file of ["accounts.gz", "accounts-2026-12-23T03-00-00.jsonl.gz", "fingerprints.gz"]) {
    await writeFile(join(folder, file), "");
    await utimes(join(folder, file), NOW, NOW);
  }
  expect(await clearForgotten(folder, later(27.9))).toEqual([]);
  expect((await clearForgotten(folder, later(28.1))).toSorted()).toEqual(["accounts-2026-12-23T03-00-00.jsonl.gz", "accounts.gz"]);
  expect(await readdir(folder)).toEqual(["fingerprints.gz"]);
  expect(await clearForgotten(join(folder, "nowhere"), NOW)).toEqual([]);
});
