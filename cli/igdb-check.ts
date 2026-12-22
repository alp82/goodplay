import { igdbCredentials } from "../core/config.ts";
import { checkIgdb } from "../core/igdb/check.ts";
import { IgdbClient } from "../core/igdb/client.ts";
import { log } from "./run.ts";

try {
  const client = new IgdbClient({ credentials: igdbCredentials(), log });
  const results = await checkIgdb(client);
  for (const { name, ok, detail } of results) console.log(`${ok ? "ok  " : "FAIL"} ${name}\n     ${detail}`);
  const failed = results.filter((result) => !result.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} checks passed, with ${client.requests} requests.`);
  process.exit(failed > 0 ? 1 : 0);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
