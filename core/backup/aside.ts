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
/** The comment on the one that was there before, with the time after it. */
export const REPLACED = "goodplay: replaced ";

const stampOf = (date: Date) => date.toISOString().slice(0, 19).replaceAll(/\D/g, "_");
const PUT_ASIDE = /^before_(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)_(\d\d)$/;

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

/** Throws away what was put aside, once it is old: tables from before a migration, and the database that another one has replaced. */
export async function clearAside(sql: Queryable, now: Date): Promise<string[]> {
  const isOld = (then: Date) => now.getTime() - then.getTime() > STAYS;
  const schemas = await sql<{ name: string }[]>`select nspname as name from pg_namespace where nspname like 'before\\_%'`;
  const old = schemas.map(({ name }) => name).filter((name) => {
    const [, ...at] = PUT_ASIDE.exec(name) ?? [];
    return at.length === 6 && isOld(new Date(`${at.slice(0, 3).join("-")}T${at.slice(3).join(":")}Z`));
  });
  for (const name of old) await sql`drop schema ${sql(name)} cascade`;
  const [before] = await sql<{ name: string; says: string | null }[]>`
    select datname as name, shobj_description(oid, 'pg_database') as says from pg_database
    where datname = current_database() || '_before' and pg_has_role(datdba, 'member')`;
  if (before?.says?.startsWith(REPLACED) && isOld(new Date(before.says.slice(REPLACED.length)))) {
    await sql`drop database ${sql(before.name)}`;
    old.push(before.name);
  }
  return old;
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
