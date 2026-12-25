import type { CatalogQuery } from "../core/catalog/query.ts";
import { type FoundPage, findWished as find } from "../core/find/index.ts";
import { calculateForPage, visitorOf } from "./calculating/ask.server.ts";
import { sql } from "./database.server.ts";
import { readMix } from "./feel/query.ts";
import { gamesWith } from "./word-planet.server.ts";

type Feels = Pick<CatalogQuery, "words" | "feel">;

/** The games that have all of the words, and fit the sentence. What a sentence means is compared with all games, so a worker does that. */
export async function gamesThatFeel({ words, feel }: Feels, request: Request): Promise<number[]> {
  const having = words && (gamesWith(words) ?? []);
  if (!feel) return having ?? [];
  const fit = await calculateForPage("allOf", { mix: readMix(new URLSearchParams(feel)) }, visitorOf(request));
  const has = having && new Set(having);
  return has ? fit.filter((id) => has.has(id)) : fit;
}

/** The games that somebody asks for on "All games" and in Charts. */
export const findWished = (query: CatalogQuery, request: Request, options: { withPlaces?: boolean; scored?: boolean } = {}): Promise<FoundPage> =>
  find(sql, query, { withPlaces: true, ...options, gamesThatFeel: (feels) => gamesThatFeel(feels, request), byFeel: (wish) => calculateForPage("alike", wish, visitorOf(request)) });
