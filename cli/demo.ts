import { databaseServer } from "../core/config.ts";
import { recreateDatabase } from "../core/db/client.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { run } from "./run.ts";

const url = await recreateDatabase(databaseServer(), "goodplay_demo").catch((error: { code?: string }) => {
  console.error(error.code === "ECONNREFUSED" ? "The database is not running. Start it with: npm run db:up" : error);
  process.exit(1);
});

await run(async ({ sql, log }) => {
  await loadMadeUpCatalog(sql, log);
  log(`The made-up catalog is ready. See it with:\n\n  GOODPLAY_DATABASE=goodplay_demo npm run dev\n`);
}, { url, migrates: true });
