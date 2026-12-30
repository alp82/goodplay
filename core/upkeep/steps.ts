import { syncVideos } from "../youtube/index.ts";
import { existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname } from "node:path";
import { gotWorse, isOverLimit, keepAudit, runAudit } from "../audit/index.ts";
import { clearAside, clearForgotten, writeDailyBackup } from "../backup/index.ts";
import type { Database } from "../db/client.ts";
import { rebuildFamilies } from "../fingerprint/games.ts";
import { takeTurn } from "../fingerprint/lists.ts";
import type { IgdbClient } from "../igdb/client.ts";
import { callTheRoll, importAll, importChanges, type ImportOptions, type ImportResult } from "../igdb/import.ts";
import type { Origin } from "../igdb/store.ts";
import type { Clock } from "../limiter.ts";
import { rebuildAll } from "../rebuild.ts";
import type { SteamClient } from "../steam/client.ts";
import { syncSteamStore } from "../steam/store.ts";
import { syncSteamReviews } from "../steam/sync.ts";
import type { WikidataClient } from "../wikidata/client.ts";
import { importWikidata } from "../wikidata/import.ts";
import { importWikipedia, type WikipediaClient } from "../wikipedia/index.ts";
import { MINUTE, type StepName } from "./schedule.ts";
import { tidy } from "./tidy.ts";

/** After this long on Steam the other steps get a turn. */
const STEAM_TURN = 30 * MINUTE;

/** Where the data comes from. Tests put made-up servers here. */
export interface Sources {
  origin: Origin;
  /** Made when it is needed, so that missing keys stop only the steps that need them. */
  igdb: () => IgdbClient;
  steam: () => SteamClient;
  wikidata: () => WikidataClient;
  wikipedia: () => WikipediaClient;
  /** For the pauses between two calls to Steam. */
  steamPace?: { clock: Clock; spacing: number };
}

export interface StepContext {
  sql: Database;
  sources: Sources;
  /** This database's own folder in each place for backups. */
  backups: string[];
  now: () => Date;
  signal: AbortSignal;
  log: (message: string) => void;
  /** A person says that the numbers are right, however they look. */
  trust: boolean;
}

export interface StepResult {
  counts: Record<string, number>;
  /** It was asked to stop and ended before it was done. */
  stopped?: boolean;
}

/** What each step does. It throws when it fails, and a Doubt when the numbers look wrong. */
export const WORK: Record<StepName, (context: StepContext) => Promise<StepResult>> = {
  async backup({ sql, backups, now, trust, log }) {
    const problems: unknown[] = [];
    await clearAside(sql, now()).catch((error) => problems.push(error));
    let counts: Record<string, number> = {};
    const disks = new Set<number>();
    // Each place by itself, so that a full or missing disk costs only the backups on it.
    for (const [index, folder] of backups.entries()) {
      try {
        // An empty folder where a disk belongs would be on the first disk, and nobody would notice.
        if (index > 0 && !existsSync(dirname(folder))) throw new Error("The second place for backups isn't there. Is its disk connected?");
        await clearForgotten(dirname(folder), now()).catch((error) => problems.push(error));
        counts = await writeDailyBackup(sql, folder, { now: now(), trust, log });
        disks.add((await stat(folder)).dev);
      } catch (error) {
        problems.push(error);
      }
    }
    if (problems.length > 0) throw problems[0];
    return { counts: Object.fromEntries(Object.entries({ ...counts, disk: disks.size }).map(([word, many]) => [many === 1 ? word : `${word}s`, many])) };
  },
  full: (context) => fromIgdb(context, importAll),
  async changes(context) {
    const result = await fromIgdb(context, importChanges);
    if (!result.stopped && context.sources.origin === "igdb") {
      try { Object.assign(result.counts, await syncVideos(context.sql, context.signal)); }
      catch { context.log("Video checks failed. Retrying at the next update."); }
    }
    return result;
  },
  "roll-call": (context) => fromIgdb(context, callTheRoll),

  async wikidata({ sql, sources, signal, now, log, trust }) {
    const client = sources.wikidata();
    const { listed, read, ended } = await importWikidata({ sql, client, signal, now, log, trust });
    return { counts: { requests: client.requests, ...(listed === null ? {} : { listed }), read }, stopped: ended === "stopped" };
  },

  async wikipedia({ sql, sources, signal, now, log, trust }) {
    const client = sources.wikipedia();
    const { listed, read, unreadable, ended } = await importWikipedia({ sql, client, signal, now, log, trust });
    return { counts: { requests: client.requests, ...(listed === null ? {} : { listed }), read, ...(unreadable > 0 && { unreadable }) }, stopped: ended === "stopped" };
  },

  async rebuild({ sql, signal, now, log, trust }) {
    const stock = await rebuildAll(sql, { now, log, signal, doubt: !trust });
    // A new port shares the fingerprint of the game that was judged for it.
    await takeTurn(sql, (tx) => rebuildFamilies(tx, now()));
    return { counts: stock };
  },

  /** Too many of something stops nothing. The status says so until an audit finds fewer. */
  async audit({ sql, now }) {
    const at = now();
    const audit = await runAudit(sql, at);
    await keepAudit(sql, audit, at);
    return { counts: { "above their limit": audit.lines.filter(isOverLimit).length, worse: audit.lines.filter(gotWorse).length } };
  },

  async store({ sql, sources, signal, now, log }) {
    const { calls, asked, ages, german, ended } = await syncSteamStore({
      sql, client: sources.steam(), signal, now, log, until: new Date(now().getTime() + STEAM_TURN), ...sources.steamPace,
    });
    if (ended === "refused by Steam" || ended === "too many errors") throw new Error(`Steam: ${ended} after ${calls} calls.`);
    return { counts: { calls, asked, ages, german }, stopped: ended === "stopped" };
  },

  async steam({ sql, sources, signal, now, log, trust }) {
    const { calls, stored, ended } = await syncSteamReviews({
      sql, client: sources.steam(), signal, now, log, trust, until: new Date(now().getTime() + STEAM_TURN), ...sources.steamPace,
    });
    if (ended === "refused by Steam" || ended === "too many errors") throw new Error(`Steam: ${ended} after ${calls} calls.`);
    return { counts: { calls, stored }, stopped: ended === "stopped" };
  },

  tidy: async ({ sql, now }) => ({ counts: await tidy(sql, now()) }),
};

async function fromIgdb({ sql, sources, signal, now, log, trust }: StepContext, read: (options: ImportOptions) => Promise<ImportResult>): Promise<StepResult> {
  const client = sources.igdb();
  const { state, stored, gone } = await read({ sql, client, origin: sources.origin, signal, now, log, trust });
  return { counts: { requests: client.requests, stored, gone }, stopped: state === "stopped" };
}
