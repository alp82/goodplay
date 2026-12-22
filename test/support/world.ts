import { onTestFinished } from "vitest";
import type { Database } from "../../core/db/client.ts";
import { IgdbClient } from "../../core/igdb/client.ts";
import type { ImportOptions } from "../../core/igdb/import.ts";
import type { Clock } from "../../core/limiter.ts";
import { madeUpCatalog } from "../../made-up/catalog.ts";
import { type FakeIgdb, startFakeIgdb } from "../../made-up/fake-igdb.ts";
import type { IgdbTables } from "../../made-up/tables.ts";

/** Runs a hundred times faster than real time, so waiting for a rate limit doesn't slow the tests down. */
export const fastClock: Clock = {
  now: () => performance.now() * 100,
  sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds / 100)),
};

export const BEGINNING = new Date("2026-12-01T00:00:00Z");

export interface World {
  tables: IgdbTables;
  igdb: FakeIgdb;
  client: IgdbClient;
  /** Moves the clock of the importer and of IGDB's change dates. */
  setTime(time: Date): void;
  options(more?: Partial<ImportOptions>): ImportOptions;
  logged: string[];
}

/** A made-up IGDB with its own clock, ready to import from. */
export async function world(sql: Database): Promise<World> {
  let time = BEGINNING;
  const tables = madeUpCatalog(seconds(new Date("2026-11-01T00:00:00Z")));
  const igdb = await startFakeIgdb(tables, { enforceLimits: false });
  onTestFinished(() => igdb.close());
  const logged: string[] = [];
  const client = new IgdbClient({ ...igdb, clock: fastClock, log: (message) => logged.push(message) });
  return {
    tables,
    igdb,
    client,
    logged,
    setTime(next) {
      time = next;
      tables.now = seconds(next);
    },
    options: (more) => ({
      sql, client, origin: "made-up", now: () => time, log: (message) => logged.push(message), ...more,
    }),
  };
}

export const seconds = (date: Date): number => Math.floor(date.getTime() / 1000);
