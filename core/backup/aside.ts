import type { Queryable, Transaction } from "../db/client.ts";
import { CANT_COME_AGAIN } from "./parts.ts";

const DAY = 24 * 60 * 60 * 1000;
/**
 * How long something stays that was put aside. The backups that Coolify makes
 * have the tables in them, too, and are kept for 21 days. So whoever has deleted
 * their account is gone from everywhere after 30 days, as /privacy says.
 */
export const STAYS = 7 * DAY;

/** The comment on a database that was just put in the place of another one. The file it came from is its backup. */
export const JUST_PUT_IN = "goodplay: just put in";

const stampOf = (date: Date) => date.toISOString().slice(0, 19).replaceAll(/\D/g, "_");
/**
 * What a database is called once another one has its place. Each has its time
 * in its name, so that none ever takes the name of an earlier one.
 */
export const replacedName = (database: string, at: Date) => `${database}_before_${stampOf(at)}`;
/** When a database was replaced, or null when it is another one. */
export const replacedAt = (database: string, name: string) => timeAfter(`${database}_before_`, name);

function timeAfter(prefix: string, name: string): Date | null {
  const [, date, ...time] = /^(\d{4}_\d\d_\d\d)_(\d\d)_(\d\d)_(\d\d)$/.exec(name.startsWith(prefix) ? name.slice(prefix.length) : "") ?? [];
  return date ? new Date(`${date.replaceAll("_", "-")}T${time.join(":")}Z`) : null;
}

/**
 * Keeps the tables that can't be fetched again as they are, in a schema of
 * their own. A backup knows their columns, and this doesn't: so a version can
 * do it that is newer than the tables. The site can't read them there.
 */
export async function keepTables(tx: Transaction, now: Date): Promise<string | null> {
  const tables = await tx<{ name: string }[]>`select relname as name from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname = any (${CANT_COME_AGAIN()})`;
  if (tables.length === 0) return null;
  const schema = `before_${stampOf(now)}`;
  await tx`create schema ${tx(schema)}`;
  for (const { name } of tables) await tx`create table ${tx(schema)}.${tx(name)} as table public.${tx(name)}`;
  return schema;
}

/** Throws away what was put aside, once it is old: tables from before a migration, and each database that another one has replaced. */
export async function clearAside(sql: Queryable, now: Date): Promise<string[]> {
  const isOld = (then: Date | null) => then !== null && now.getTime() - then.getTime() > STAYS;
  const schemas = await sql<{ name: string }[]>`select nspname as name from pg_namespace where nspname like 'before\\_%'`;
  const oldSchemas = schemas.map(({ name }) => name).filter((name) => isOld(timeAfter("before_", name)));
  for (const name of oldSchemas) await sql`drop schema ${sql(name)} cascade`;
  const databases = await sql<{ name: string; ours: string }[]>`select datname as name, current_database() as ours from pg_database where pg_has_role(datdba, 'member') order by datname`;
  const oldDatabases = databases.filter(({ name, ours }) => isOld(replacedAt(ours, name))).map(({ name }) => name);
  for (const name of oldDatabases) await sql`drop database ${sql(name)} with (force)`;
  return [...oldSchemas, ...oldDatabases];
}

export async function isJustPutIn(sql: Queryable): Promise<boolean> {
  const [row] = await sql<[{ says: string | null }]>`select shobj_description(oid, 'pg_database') as says from pg_database where datname = current_database()`;
  return row.says === JUST_PUT_IN;
}

/** From now on it is a database like any other. */
export async function settleIn(sql: Queryable): Promise<void> {
  const [row] = await sql<[{ name: string }]>`select current_database() as name`;
  await sql`comment on database ${sql(row.name)} is null`;
}
