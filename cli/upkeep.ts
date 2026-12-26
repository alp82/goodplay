import { backupFolder, restoreDailyBackup, writeDailyBackup } from "../core/backup/index.ts";
import { databaseUrl, igdbCredentials } from "../core/config.ts";
import { connect, type Database } from "../core/db/client.ts";
import { LOCK, LockTaken, withLock } from "../core/db/locks.ts";
import { Doubt } from "../core/doubt.ts";
import { IgdbClient } from "../core/igdb/client.ts";
import { readOrigin } from "../core/igdb/store.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { createSteamClient } from "../core/steam/client.ts";
import { describeStatus, isStep, noteDoubt, runUpkeep, STEPS, type StepName } from "../core/upkeep/index.ts";
import { WikidataClient } from "../core/wikidata/client.ts";
import { WikipediaClient } from "../core/wikipedia/index.ts";
import { readFlags, run } from "./run.ts";

/** The server allows 40 for all programs together, and the steps come one after the other. */
const CONNECTIONS = 4;

const usage = `Use:
  npm run upkeep                         Do everything that is due, and nothing else
  npm run upkeep -- status               Whether all is well, in ten lines. Ends with 1 when somebody has to act now
  npm run upkeep -- backup               Make a backup now, and nothing else
  npm run upkeep -- restore [folder]     Put the newest backups into a database that has a catalog
  npm run upkeep -- --now=<steps>        Do these steps too, although they aren't due
  npm run upkeep -- --accept=<steps>     Do these steps now and take what comes out, however it looks

Steps: ${STEPS.join(", ")}. Several are separated by commas.
Backups go into the folder of GOODPLAY_BACKUPS, or into backups/, and a second time into the one of GOODPLAY_BACKUPS_COPY.`;

const [action, from, ...more] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const ACTIONS = ["status", "backup", "restore"];
if ((action !== undefined && !ACTIONS.includes(action)) || (from !== undefined && action !== "restore") || more.length > 0) stop();
const flags = readFlags(["now", "accept", "for-next-version"]);
const [force, accept] = [steps(flags.now), steps(flags.accept)];

await run(async ({ signal, log }) => {
  const sql = connect(databaseUrl(), { max: CONNECTIONS });
  const places = [process.env.GOODPLAY_BACKUPS || "backups", process.env.GOODPLAY_BACKUPS_COPY || []].flat();
  try {
    if (action === "status") {
      const { ok, lines } = await describeStatus(sql);
      for (const line of lines) console.log(line);
      return ok ? 0 : 1;
    }
    if (action === "backup") {
      const doubt = await backUp(sql, places, { isForNextVersion: flags["for-next-version"] !== undefined });
      log(doubt ? `The backup is made, and somebody has to look at it: ${doubt}` : "The backup is made.");
      return 0;
    }
    if (action === "restore") {
      await restore(sql, places, { log, signal });
      return 0;
    }
    if ((await readOrigin(sql)) === "made-up") throw new Error("Made-up games stay as they are and need no upkeep.");
    const report = await runUpkeep({
      sql, backups: places, force, accept, signal, log,
      sources: {
        origin: "igdb",
        igdb: () => new IgdbClient({ credentials: igdbCredentials(), log }),
        steam: () => createSteamClient(),
        wikidata: () => new WikidataClient({ log }),
        wikipedia: () => new WikipediaClient({ log }),
      },
    });
    log(report.steps.length === 0 ? "Nothing is due." : `${report.steps.length} steps, ${report.state}.${report.state === "stopped" ? " The next run goes on from here." : ""}`);
    return report.state === "failed" ? 1 : 0;
  } catch (error) {
    if (!(error instanceof LockTaken) || action === "backup" || action === "restore") throw error;
    // Started twice, as a timer does. The first one does the work.
    log(error.message);
    return 0;
  } finally {
    // What a step has given up may still hold a connection.
    await sql.end({ timeout: 5 });
  }
  // Whoever only asks how things are changes nothing.
}, { migrates: action === undefined });

/** The next version isn't kept out by a doubt. The file is kept all the same, and /health says that somebody has to look. */
async function backUp(sql: Database, places: string[], { isForNextVersion }: { isForNextVersion: boolean }): Promise<string | null> {
  return withLock(sql, LOCK.upkeep, "Upkeep is at work on this database. Try again when it is done.", async () => {
    let doubt: string | null = null;
    const failures: Error[] = [];
    for (const place of places) {
      try {
        await writeDailyBackup(sql, await backupFolder(sql, place), { now: new Date(), keepsDoubtful: isForNextVersion });
      } catch (error) {
        if (!isForNextVersion || !(error instanceof Doubt)) failures.push(error as Error);
        else doubt = error.message;
      }
    }
    if (failures.length) throw failures.find((failure) => !(failure instanceof Doubt)) ?? failures[0];
    if (doubt) await noteDoubt(sql, "backup", doubt);
    return doubt;
  });
}

async function restore(sql: Database, places: string[], { log, signal }: { log: (line: string) => void; signal: AbortSignal }): Promise<void> {
  const folders = await Promise.all(places.map((place) => backupFolder(sql, place)));

  const restored = await restoreDailyBackup(sql, from ?? folders, { now: new Date(), log });
  for (const { part, file, added, alreadyThere, missing } of restored) {
    log(file ? `${part}: ${added} added from ${file}, ${alreadyThere} were there already${missing > 0 ? `, ${missing} are about games that this catalog doesn't have` : ""}` : `${part}: there is no backup`);
  }
  if (restored.some(({ part, added }) => part === "decisions" && added > 0)) await rebuildAll(sql, { log, signal });
  const incomplete = restored.filter(({ missing }) => missing > 0);
  if (incomplete.length) throw new Error(`Could not restore entries for missing games: ${incomplete.map(({ part, missing }) => `${part} (${missing})`).join(", ")}`);
  if (!restored.some(({ file }) => file)) throw new Error("No backups found to restore.");
}

function steps(value: string | undefined): StepName[] {
  const names = value?.split(",") ?? [];
  if (value !== undefined && !names.every(isStep)) stop();
  return names.filter(isStep);
}

function stop(): never {
  console.error(usage);
  process.exit(2);
}
