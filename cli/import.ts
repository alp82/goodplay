import { igdbCredentials } from "../core/config.ts";
import { IgdbClient } from "../core/igdb/client.ts";
import { importAll, importChanges, importScenes } from "../core/igdb/import.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { readFlags, run } from "./run.ts";

const kind = process.argv[2];
if (kind !== "full" && kind !== "update" && kind !== "pictures") {
  console.error("Use: node cli/import.ts full [--restart] | update, both with --no-rebuild to skip the calculations afterwards, or pictures");
  process.exit(2);
}
const flags = readFlags(["restart", "no-rebuild"]);

await run(async ({ sql, signal, log }) => {
  const client = new IgdbClient({ credentials: igdbCredentials(), log });
  const options = { sql, client, origin: "igdb", signal, log } as const;
  if (kind === "pictures") {
    const state = await importScenes(options);
    log(`${client.requests} requests to IGDB.${state === "stopped" ? " Stopped. The same command starts over." : ""}`);
    return;
  }
  const { state } =
    kind === "full"
      ? await importAll({ ...options, restart: flags.restart !== undefined })
      : await importChanges(options);
  log(`${client.requests} requests to IGDB.`);
  if (state === "stopped") {
    log("Stopped. Run the same command again to go on from here.");
    return;
  }
  if (flags["no-rebuild"] !== undefined) return;
  log("The import is complete. Now everything that follows from it is calculated. If this is cut short, use: npm run rebuild");
  await rebuildAll(sql, { log, signal });
}, { migrates: true });
