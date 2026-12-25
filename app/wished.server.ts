import type { CatalogQuery } from "../core/catalog/query.ts";
import { MOST_RESULTS } from "../core/feel/index.ts";
import { type FoundPage, findWished as find } from "../core/find/index.ts";
import { calculateForPage, type Visitor, visitorOf } from "./calculating/ask.server.ts";
import { sql } from "./database.server.ts";
import { readMix } from "./feel/query.ts";
import { gamesWith } from "./word-planet.server.ts";

type Feels = Pick<CatalogQuery, "words" | "feel">;

/** The games that have all of the words, and fit the sentence. What a sentence means is compared with all games, so a worker does that. */
export async function gamesThatFeel({ words, feel }: Feels, visitor: Visitor): Promise<number[]> {
  const having = words && ((await gamesWith(words)) ?? []);
  if (!feel) return having ?? [];
  const fit = await calculateForPage("allOf", { mix: readMix(new URLSearchParams(feel)) }, visitor);
  const has = having && new Set(having);
  return has ? fit.filter((id) => has.has(id)) : fit;
}

/** A sentence names the games that fit best, and more would fit. Then nobody knows how many there are. */
export const hasMoreThatFeel = async ({ feel }: Pick<CatalogQuery, "feel">, visitor: Visitor): Promise<boolean> => feel !== null && (await gamesThatFeel({ words: null, feel }, visitor)).length >= MOST_RESULTS;

/** The games that somebody asks for on "All games" and in Charts. */
export const findWished = (query: CatalogQuery, request: Request, options: { withPlaces?: boolean; scored?: boolean } = {}): Promise<FoundPage> =>
  find(sql, query, { withPlaces: true, ...options, gamesThatFeel: (feels) => gamesThatFeel(feels, visitorOf(request)), byFeel: (wish) => calculateForPage("alike", wish, visitorOf(request)) });
