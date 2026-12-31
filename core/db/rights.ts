import type { Queryable } from "./client.ts";

/** What the public site and its workers log in as. ops/coolify/server.sql makes it. On your own computer there is none, and nothing happens here. */
export const SITE = "goodplay_site";

/** The only tables that a page writes to. It reads all of them, also new ones. Everything else is written by upkeep, which owns them. */
export const WRITTEN_BY_SITE = [
  "account_batches", "account_clients", "account_collections", "account_grants",
  "account_leanings", "account_list_places", "account_lists", "account_proofs", "account_requests", "account_sessions", "account_states", "account_tries", "account_verdicts", "account_ways", "accounts",
];

const READS = ["SELECT"];
const WRITES = ["DELETE", "INSERT", "SELECT", "UPDATE"];

/** Gives the site exactly these rights, and touches only the tables where it has others. Returns their names. */
export async function giveRights(sql: Queryable): Promise<string[]> {
  const tables = await sql<{ name: string; rights: string[] }[]>`
    select c.relname as name, array(select privilege_type from aclexplode(c.relacl) where grantee = r.oid order by 1) as rights
    from pg_class c, pg_roles r
    where r.rolname = ${SITE} and c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') order by 1`;
  const wrong = tables.filter(({ name, rights }) => rights.join() !== (WRITTEN_BY_SITE.includes(name) ? WRITES : READS).join());
  for (const { name } of wrong) {
    await sql`revoke all on ${sql(name)} from ${sql(SITE)}`;
    await sql`grant select on ${sql(name)} to ${sql(SITE)}`;
    if (WRITTEN_BY_SITE.includes(name)) await sql`grant insert, update, delete on ${sql(name)} to ${sql(SITE)}`;
  }
  return wrong.map(({ name }) => name);
}
