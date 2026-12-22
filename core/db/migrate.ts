import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Database } from "./client.ts";
import { LOCK } from "./locks.ts";

const MIGRATIONS = join(import.meta.dirname, "migrations");

/** Applies the SQL files that this database hasn't seen, in name order. Returns their names. */
export async function migrate(sql: Database): Promise<string[]> {
  const files = (await readdir(MIGRATIONS)).filter((file) => file.endsWith(".sql")).toSorted();
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.migration})`;
    await tx`
      create table if not exists migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )`;
    const applied = new Set((await tx<{ name: string }[]>`select name from migrations`).map((row) => row.name));
    const pending = files.filter((file) => !applied.has(file));
    for (const file of pending) {
      await tx.unsafe(await readFile(join(MIGRATIONS, file), "utf8"));
      await tx`insert into migrations (name) values (${file})`;
    }
    return pending;
  });
}
