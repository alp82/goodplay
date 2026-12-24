import { rebuildCatalog, rebuildSearchNames } from "./catalog/rebuild.ts";
import { storeCorrections } from "./catalog/corrections.ts";
import { rebuildFoldings } from "./catalog/foldings.ts";
import { rebuildWays } from "./catalog/ways.ts";
import { rebuildCritics } from "./critics/index.ts";
import type { Database, Queryable } from "./db/client.ts";
import { LOCK } from "./db/locks.ts";
import { count, Doubt, tooMany } from "./doubt.ts";
import { sureIds } from "./matching/counts.ts";
import { type Judge, settleMatches } from "./matching/matches.ts";
import { judgeSteamApps } from "./matching/rebuild.ts";
import { rebuildPlanet } from "./planet/index.ts";
import { rebuildScores } from "./scoring/rebuild.ts";
import { rebuildSimilarGames } from "./similarity/rebuild.ts";
import { type MatchedSource, matchedSources, SOURCES } from "./sources.ts";
import { judgeItems } from "./wikidata/rebuild.ts";

/** Who judges the ids of a source, in the order of core/sources.ts: Wikidata's go by Steam's. */
const JUDGES: Record<MatchedSource, Judge> = {
  steam: judgeSteamApps,
  wikidata: judgeItems,
};

type Matches = `${(typeof SOURCES)[MatchedSource]["title"]} matches`;
const matchesOf = (id: MatchedSource): Matches => `${SOURCES[id].title} matches`;
const forEachSource = (numberOf: (id: MatchedSource) => number) =>
  Object.fromEntries(matchedSources.map((id) => [matchesOf(id), numberOf(id)])) as Record<Matches, number>;

/** What a rebuild makes, and which share of it may be gone afterwards. With more, a rule or a source is broken. */
const MAX_LOST = {
  "listed games": 0.03,
  ...forEachSource((id) => SOURCES[id].matches.mostLost),
  scores: 0.05,
  "combined scores": 0.05,
  "names to search": 0.05,
};
export type Stock = Record<keyof typeof MAX_LOST, number>;

export async function takeStock(sql: Queryable): Promise<Stock> {
  const matches = new Map<MatchedSource, number>();
  for (const id of matchedSources) matches.set(id, (await sql<[{ sure: number }]>`select count(*)::int as sure from ${sureIds(sql, id)} e`)[0].sure);
  const [stock] = await sql<[Omit<Stock, Matches>]>`
    select (select count(*)::int from catalog) as "listed games",
      (select count(*)::int from game_scores) as scores,
      (select count(*)::int from game_scores where combined is not null) as "combined scores",
      (select count(*)::int from search_names) as "names to search"`;
  return { ...stock, ...forEachSource((id) => matches.get(id) ?? 0) };
}

/**
 * Calculates everything that follows from what the sources said: foldings,
 * matches, scores, the catalog, search names, similar games and the planet.
 */
export async function rebuildAll(
  sql: Database,
  options: {
    now?: () => Date;
    log?: (message: string) => void;
    /** When it aborts, the catalog stays as it was, or is new and some games still have their old similar games. */
    signal?: AbortSignal;
    /** For a rebuild that nobody watches: when far less comes out than before, all of it stays as it was. */
    doubt?: boolean;
  } = {},
): Promise<Stock> {
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  const timed = async (name: string, work: () => Promise<unknown>) => {
    options.signal?.throwIfAborted();
    const start = performance.now();
    await work();
    log(`${name}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  };
  const stock = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const before = await takeStock(tx);
    await storeCorrections(tx);
    await timed("editions, add-ons and ports", () => rebuildFoldings(tx));
    for (const id of matchedSources) await timed(matchesOf(id), () => settleMatches(tx, id, JUDGES[id], now()));
    await timed("critics", () => rebuildCritics(tx, now()));
    await timed("scores", () => rebuildScores(tx, now()));
    await timed("catalog", () => rebuildCatalog(tx, now()));
    await timed("ways to play", () => rebuildWays(tx));
    await timed("search names", () => rebuildSearchNames(tx));
    const after = await takeStock(tx);
    if (options.doubt) assertLittleLost(before, after);
    return after;
  });
  await sql`vacuum analyze catalog`;
  await sql`vacuum analyze search_names`;
  await sql`vacuum analyze search_words`;
  await timed("similar games", () => rebuildSimilarGames(sql, now(), log, options.signal));
  await timed("the planet", () => rebuildPlanet(sql, { now: now(), log, signal: options.signal }));
  return stock;
}

function assertLittleLost(before: Stock, after: Stock): void {
  const lost = (Object.keys(MAX_LOST) as (keyof Stock)[]).filter((what) => tooMany(before[what] - after[what], before[what], MAX_LOST[what]));
  if (lost.length === 0) return;
  throw new Doubt(`Of ${lost.map((what) => `${count(before[what])} ${what} only ${count(after[what])}`).join(", and of ")} would be left. The catalog stays as it was.`);
}
