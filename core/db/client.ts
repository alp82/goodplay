import postgres from "postgres";
import type { ISql, PendingQuery, Row, Sql, TransactionSql } from "postgres";

export type Database = Sql;
/** The pool or an open transaction: whatever a query can run on. */
export type Queryable = ISql;
export type Transaction = TransactionSql;
/** A piece of SQL to build a query from. */
export type Fragment = PendingQuery<Row[]>;

export function connect(url: string, options: { max?: number } = {}): Database {
  return postgres(url, {
    max: options.max ?? 10,
    onnotice: () => {},
    connection: { application_name: "goodplay" },
  });
}

/** The same server, another database. */
export function withDatabase(url: string, name: string): string {
  const changed = new URL(url);
  changed.pathname = `/${name}`;
  return changed.href;
}

const DATABASE_NAME = /^goodplay_[a-z0-9_]+$/;

/**
 * Creates an empty database beside the main one, dropping one of the same name.
 * Only names that start with goodplay_ are accepted, so it can't drop the real catalog.
 */
export async function recreateDatabase(url: string, name: string): Promise<string> {
  await dropDatabase(url, name);
  const admin = connect(url, { max: 1 });
  try {
    await admin`create database ${admin(name)}`;
  } finally {
    await admin.end();
  }
  return withDatabase(url, name);
}

export async function dropDatabase(url: string, name: string): Promise<void> {
  if (!DATABASE_NAME.test(name)) throw new Error(`Refusing to drop the database "${name}".`);
  const admin = connect(url, { max: 1 });
  try {
    await admin`drop database if exists ${admin(name)} with (force)`;
  } finally {
    await admin.end();
  }
}
