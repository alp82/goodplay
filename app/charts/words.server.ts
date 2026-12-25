import { passing } from "../../core/catalog/charts.ts";
import type { CatalogQuery } from "../../core/catalog/query.ts";
import { sql } from "../database.server.ts";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { readMix } from "../feel/query.ts";
import { wordPlanet } from "../word-planet.server.ts";
import { findWished } from "../wished.server.ts";
import { wordCalled } from "../word-planet/words.ts";
import { CHARTS } from "./address.ts";

/** So many answers are kept, each for so long in milliseconds. */
const [KEPT, FRESH] = [80, 600_000];
const kept = new Map<string, { games: Promise<number[]>; at: number }>();

/** The games that everything but the words lets through. Somebody who chooses one word after the other asks for the same ones each time. */
async function gamesBeside(query: CatalogQuery, request: Request): Promise<number[]> {
  const beside: CatalogQuery = { ...query, words: null, side: query.score === null ? "both" : query.side, sort: query.sort === "newest" ? "newest" : "popular", page: 1 };
  const key = CHARTS.write(beside);
  const known = kept.get(key);
  if (known && performance.now() - known.at < FRESH) return known.games;
  const games = readBeside(beside, request);
  if (kept.size >= KEPT) kept.clear();
  kept.set(key, { games, at: performance.now() });
  void games.then((ids) => ids.length === 0 && kept.delete(key), () => kept.delete(key));
  return games;
}

async function readBeside(query: CatalogQuery, request: Request): Promise<number[]> {
  await wordPlanet.started;
  const all = [...(wordPlanet.games ?? [])];
  if (query.text) return (await findWished({ ...query, sort: "relevance" }, request)).placed;
  const fit = query.feel ? new Set(await calculateForPage("allOf", { mix: readMix(new URLSearchParams(query.feel)) }, visitorOf(request))) : null;
  return passing(sql, query, fit ? all.filter((id) => fit.has(id)) : all);
}

/** For each word of the planet how many games would be left with it. Null when nobody can say it right now. */
export async function countWords(query: CatalogQuery, request: Request): Promise<number[] | null> {
  const chosen = (query.words ?? []).flatMap((slug) => wordCalled(slug)?.address ?? []);
  return wordPlanet.countsWith(chosen, await gamesBeside(query, request));
}
