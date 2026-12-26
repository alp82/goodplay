import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Database, Queryable, Transaction } from "./client.ts";
import { LOCK } from "./locks.ts";
import { giveRights } from "./rights.ts";

const MIGRATIONS = join(import.meta.dirname, "migrations");

const files = async () => (await readdir(MIGRATIONS)).filter((file) => file.endsWith(".sql")).toSorted();

/** The SQL files that this database hasn't seen. It changes nothing. A site that was built brings its own list. */
export async function pendingMigrations(sql: Queryable, names?: string[]): Promise<string[]> {
  const [table] = await sql`select where to_regclass('migrations') is not null`;
  const applied = new Set(table ? (await sql<{ name: string }[]>`select name from migrations`).map((row) => row.name) : []);
  return (names ?? (await files())).filter((file) => !applied.has(file));
}

/** Stops a program that doesn't fit its database, before it does anything. */
export async function assertMigrated(sql: Database): Promise<void> {
  const pending = await pendingMigrations(sql);
  if (pending.length > 0) throw new Error(lacks(sql, pending));
}

export const lacks = (sql: Database, pending: string[]): string =>
  `The database ${sql.options.database ?? ""} lacks ${pending.join(", ")}. If it is the right one, bring it up to date with: npm run db:migrate`;

/**
 * Applies the SQL files that this database hasn't seen, in name order, and gives
 * the public site its rights to new tables. Returns the names of the files.
 * `first` is done before the first of them, and is gone again when one fails.
 */
export async function migrate(sql: Database, first?: (tx: Transaction) => Promise<void>): Promise<string[]> {
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.migration})`;
    await tx`
      create table if not exists migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )`;
    const pending = await pendingMigrations(tx);
    if (first && pending.length > 0) await first(tx);
    for (const file of pending) {
      await tx.unsafe(await readFile(join(MIGRATIONS, file), "utf8"));
      await tx`insert into migrations (name) values (${file})`;
    }
    await giveRights(tx);
    return pending;
  });
}

// Only the original public catalog owns the browser entries from before this release.
const FIRST_STAMP = "2026-12-26T00:00:00Z";

/** Local game numbers belong to the database that first allocated them. A rebuild keeps this stamp. */
export async function catalogStamp(sql: Queryable): Promise<string> {
  const [row] = await sql<[{ stamp: string }]>`
    select case when applied_at < ${FIRST_STAMP}::timestamptz then ''
      else '.' || to_hex((extract(epoch from applied_at) * 1000000)::bigint) end as stamp
    from migrations order by name limit 1`;
  return row.stamp;
}
