import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { clearAside, isJustPutIn, JUST_PUT_IN, REPLACED, writeDailyBackup } from "../core/backup/index.ts";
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
async function olderDatabase(): Promise<{ sql: Database; name: string; said: string[]; log: (line: string) => void }> {
  const name = newName();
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

test("the database that was replaced goes after a week, and one that nobody has replaced stays", async () => {
  const { sql, name } = await olderDatabase();
  const before = `${name}_before`;
  await recreateDatabase(databaseUrl(), before);
  onTestFinished(() => dropDatabase(databaseUrl(), before));
  const isThere = async () => (await sql`select from pg_database where datname = ${before}`).length === 1;
  await clearAside(sql, later(400));
  expect(await isThere()).toBe(true);
  await sql`comment on database ${sql(before)} is ${sql.unsafe(`'${REPLACED}${NOW.toISOString()}'`)}`;
  await clearAside(sql, later(6));
  expect(await isThere()).toBe(true);
  expect(await clearAside(sql, later(8))).toEqual([before]);
  expect(await isThere()).toBe(false);
});
