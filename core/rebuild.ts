import { rebuildCatalog, rebuildSearchNames } from "./catalog/rebuild.ts";
import { rebuildFoldings } from "./catalog/foldings.ts";
import { rebuildCritics } from "./critics/index.ts";
import type { Database } from "./db/client.ts";
import { LOCK } from "./db/locks.ts";
import { rebuildSteamMatches } from "./matching/rebuild.ts";
import { rebuildScores } from "./scoring/rebuild.ts";
import { rebuildSimilarGames } from "./similarity/rebuild.ts";
import { rebuildWikidataMatches } from "./wikidata/rebuild.ts";

/**
 * Calculates everything that follows from what the sources said: foldings,
 * Steam and Wikidata matches, scores, the catalog, search names and similar games.
 */
export async function rebuildAll(
  sql: Database,
  options: { now?: () => Date; log?: (message: string) => void } = {},
): Promise<void> {
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  const timed = async (name: string, work: () => Promise<unknown>) => {
    const start = performance.now();
    await work();
    log(`${name}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  };
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    await timed("editions and add-ons", () => rebuildFoldings(tx));
    await timed("Steam matches", () => rebuildSteamMatches(tx, now()));
    await timed("Wikidata matches", () => rebuildWikidataMatches(tx, now()));
    await timed("critics", () => rebuildCritics(tx, now()));
    await timed("scores", () => rebuildScores(tx, now()));
    await timed("catalog", () => rebuildCatalog(tx, now()));
    await timed("search names", () => rebuildSearchNames(tx));
  });
  await sql`vacuum analyze catalog`;
  await sql`vacuum analyze search_names`;
  await sql`vacuum analyze search_words`;
  await timed("similar games", () => rebuildSimilarGames(sql, now(), log));
}
