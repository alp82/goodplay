import { randomBytes } from "node:crypto";
import { afterAll } from "vitest";
import { databaseUrl } from "../../core/config.ts";
import { connect, type Database, dropDatabase, recreateDatabase } from "../../core/db/client.ts";
import { migrate } from "../../core/db/migrate.ts";

/** An empty database of its own for one test file, dropped when the file is done. */
export async function testDatabase(): Promise<Database> {
  const server = databaseUrl();
  const name = `goodplay_test_${randomBytes(6).toString("hex")}`;
  const url = await recreateDatabase(server, name).catch((error: { code?: string }) => {
    throw error.code === "ECONNREFUSED" ? new Error("The database for tests is not running. Start it with: npm run db:test", { cause: error }) : error;
  });
  const sql = connect(url, { max: 4 });
  await migrate(sql);
  afterAll(async () => {
    await sql.end();
    await dropDatabase(server, name);
  });
  return sql;
}

/** Empties every table, so tests in a file don't depend on each other. */
export async function emptyDatabase(sql: Database): Promise<void> {
  await sql`
    truncate catalog_origin, terms, games, imports, steam_checks, score_models, wikidata_items, wikidata_lists,
      fingerprint_lists, fingerprint_refusals
    restart identity cascade`;
}
