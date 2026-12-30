import { afterAll } from "vitest";
import { databaseUrl } from "../../core/config.ts";
import { connect, type Database, dropDatabase, recreateDatabase, withDatabase } from "../../core/db/client.ts";
import { migrate } from "../../core/db/migrate.ts";
import { newName } from "./leftovers.ts";
import { copyMadeUpCatalog, reach } from "./made-up.ts";

export { addressOfSite } from "./made-up.ts";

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

/** Empties every table, so tests in a file don't depend on each other. */
export async function emptyDatabase(sql: Database): Promise<void> {
  await sql`
    truncate catalog_origin, hidden_videos, account_clients, computer_needs, terms, games, imports, steam_checks, steam_extras, steam_store, score_models, wikidata_items, wikidata_lists,
      wikipedia_articles, wikipedia_lists,
      fingerprint_lists, fingerprint_refusals, steam_calls, upkeep_runs, audits, planet, planet_regions, planet_places
    restart identity cascade`;
}
