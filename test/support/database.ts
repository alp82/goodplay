import { afterAll } from "vitest";
import { databaseUrl } from "../../core/config.ts";
import { connect, type Database, dropDatabase, recreateDatabase, withDatabase } from "../../core/db/client.ts";
import { migrate } from "../../core/db/migrate.ts";
import { giveRights, SITE } from "../../core/db/rights.ts";
import { newName } from "./leftovers.ts";
import { copyMadeUpCatalog, reach } from "./made-up.ts";

/** Opens a database that is dropped when the file is done. */
function open(name: string): Database {
  // Asked now, because a test of pages puts its own database there.
  const server = databaseUrl();
  const sql = connect(withDatabase(server, name), { max: 4 });
  afterAll(async () => {
    await sql.end();
    await dropDatabase(server, name);
  });
  return sql;
}

/** An empty database of its own for one test file. */
export async function testDatabase(): Promise<Database> {
  const name = newName();
  await reach(recreateDatabase(databaseUrl(), name));
  const sql = open(name);
  await migrate(sql);
  return sql;
}

/** The made-up catalog, in a database of its own for one test file. */
export async function madeUpDatabase(): Promise<Database> {
  return open(await copyMadeUpCatalog(databaseUrl()));
}

/**
 * The address with which the public site would log in to this database. The
 * tests of the pages use it, so a page that lacks a right fails there and not
 * for its first visitor.
 */
export async function addressOfSite(sql: Database): Promise<string> {
  const database = sql.options.database!;
  const password = "goodplay";
  // The whole server has only one, and another file may be making it right now.
  await sql`create role ${sql(SITE)} login password ${sql.unsafe(`'${password}'`)}`.catch((error: { code?: string }) => {
    if (error.code !== "42710" && error.code !== "23505") throw error;
  });
  await sql`revoke all on database ${sql(database)} from public`;
  await sql`grant connect on database ${sql(database)} to ${sql(SITE)}`;
  await giveRights(sql);
  return Object.assign(new URL(withDatabase(databaseUrl(), database)), { username: SITE, password }).href;
}

/** Empties every table, so tests in a file don't depend on each other. */
export async function emptyDatabase(sql: Database): Promise<void> {
  await sql`
    truncate catalog_origin, terms, games, imports, steam_checks, steam_extras, score_models, wikidata_items, wikidata_lists,
      wikipedia_articles, wikipedia_lists,
      fingerprint_lists, fingerprint_refusals, steam_calls, upkeep_runs, audits
    restart identity cascade`;
}
