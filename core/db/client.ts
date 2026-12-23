import postgres from "postgres";
import type { ISql, PendingQuery, Row, Sql, TransactionSql } from "postgres";

export type Database = Sql;
/** The pool or an open transaction: whatever a query can run on. */
export type Queryable = ISql;
export type Transaction = TransactionSql;
/** A piece of SQL to build a query from. */
export type Fragment = PendingQuery<Row[]>;

export interface Patience {
  /** Milliseconds that one query may take. */
  query: number;
  /** Milliseconds that it may wait for a lock, such as the one of a migration. */
  lock: number;
  /** Seconds to reach the server, and to wait before the next try. */
  reach: number;
}

/**
 * For the site. Its slowest query takes under a second, and nobody waits longer
 * than this for a page. Without a limit a few slow queries take all connections,
 * and every other page waits behind them. A command has none: a rebuild takes minutes.
 */
export const FOR_PAGES: Patience = { query: 5_000, lock: 2_000, reach: 3 };

export function connect(url: string, { max = 10, patience, forGood = false }: { max?: number; patience?: Patience; forGood?: boolean } = {}): Database {
  return postgres(url, {
    max,
    onnotice: () => {},
    // A connection is changed for a new one now and then, and its locks would be gone.
    ...(forGood && { max_lifetime: null }),
    connection: { application_name: "goodplay", ...(patience && { statement_timeout: patience.query, lock_timeout: patience.lock }) },
    // Otherwise the pause between two tries grows to 20 seconds, and the site would stay away longer than its database.
    ...(patience && { connect_timeout: patience.reach, backoff: () => patience.reach / 3 }),
  });
}

/** Too slow, not there, or on its way down or up. All of that passes, so it is worth trying again. */
const PASSING = new Set([
  "57014", "55P03", "57P01", "57P02", "57P03", "53300",
  "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "CONNECT_TIMEOUT", "CONNECTION_CLOSED", "CONNECTION_ENDED", "CONNECTION_DESTROYED",
]);

export const isPassing = (error: unknown): boolean => PASSING.has((error as { code?: string } | null)?.code ?? "");

/** The same server, another database. */
export function withDatabase(url: string, name: string): string {
  const changed = new URL(url);
  changed.pathname = `/${name}`;
  return changed.href;
}

/** Every server has this database. So the one that the address names may be the one to drop, or not be there yet. */
const connectBeside = (url: string): Database => connect(withDatabase(url, "postgres"), { max: 1 });

const DATABASE_NAME = /^goodplay_[a-z0-9_]+$/;

/**
 * Creates an empty database beside the main one, dropping one of the same name.
 * Only names that start with goodplay_ are accepted, so it can't drop the real catalog.
 */
export async function recreateDatabase(url: string, name: string): Promise<string> {
  await dropDatabase(url, name);
  const admin = connectBeside(url);
  try {
    await admin`create database ${admin(name)}`;
  } finally {
    await admin.end();
  }
  return withDatabase(url, name);
}

export async function dropDatabase(url: string, name: string): Promise<void> {
  if (!DATABASE_NAME.test(name)) throw new Error(`Refusing to drop the database "${name}".`);
  const admin = connectBeside(url);
  try {
    await admin`drop database if exists ${admin(name)} with (force)`;
  } finally {
    await admin.end();
  }
}
