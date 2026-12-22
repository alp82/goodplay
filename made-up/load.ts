import type { Database } from "../core/db/client.ts";
import { IgdbClient } from "../core/igdb/client.ts";
import { importAll } from "../core/igdb/import.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { createSteamClient } from "../core/steam/client.ts";
import { syncSteamReviews } from "../core/steam/sync.ts";
import { madeUpCatalog, madeUpSteamTotals } from "./catalog.ts";
import { startFakeIgdb } from "./fake-igdb.ts";
import { startFakeSteam } from "./fake-steam.ts";

/** Fills an empty database with the made-up catalog, through the same import, matching and scoring as real data. */
export async function loadMadeUpCatalog(sql: Database, log: (message: string) => void = () => {}): Promise<void> {
  const igdb = await startFakeIgdb(madeUpCatalog(Math.floor(Date.now() / 1000)));
  const steam = await startFakeSteam(madeUpSteamTotals());
  try {
    await importAll({ sql, client: new IgdbClient({ ...igdb, log }), origin: "made-up", log });
    await rebuildAll(sql, { log });
    await syncSteamReviews({ sql, client: createSteamClient(steam), spacing: 1, log });
    await rebuildAll(sql, { log });
  } finally {
    await igdb.close();
    await steam.close();
  }
}
