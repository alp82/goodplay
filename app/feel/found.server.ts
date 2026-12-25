import { countLeft, type Left } from "../../core/catalog/charts.ts";
import { type CatalogQuery, MOST_WORDS, readCatalogQuery, type Side } from "../../core/catalog/query.ts";
import { calculateForPage, type Visitor } from "../calculating/ask.server.ts";
import { sql } from "../database.server.ts";
import { onPlanet } from "../planet.server.ts";
import type { PlanetData } from "../planet/stage";
import { gamesThatFeel, hasMoreThatFeel } from "../wished.server.ts";
import { gamesWith } from "../word-planet.server.ts";
import { wordAt } from "../word-planet/words.ts";
import { amongParams, isEmptyMix, type Mix, mixPath } from "./query.ts";

/** A sentence that only names words of the planet says the same as choosing those words, and nobody should get other games for it. */
function wordsIn({ like, wishes }: Mix): string[] | null {
  if (like.length > 0 || wishes.length === 0 || wishes.length > MOST_WORDS) return null;
  const slugs = wishes.flatMap(({ key, amount }) => (amount === "more" ? (wordAt(key)?.slug ?? []) : []));
  return slugs.length === wishes.length ? slugs : null;
}

/** What Charts and "All games" would have to show for the same games. `open` are the words that are open on the planet, by their slugs. */
export function queryOf(mix: Mix, open: string[], side: Side): CatalogQuery {
  const beside = { ...readCatalogQuery(new URLSearchParams(amongParams(mix.among))), side };
  const words = open.length > 0 ? open : wordsIn(mix);
  return { ...beside, words, feel: words || isEmptyMix(mix) ? null : readCatalogQuery(new URLSearchParams(mixPath(mix).split("?")[1])).feel };
}

/** What stands on the door from the planet of words to Charts. Null while nobody can say which games have a word. */
export async function leftByFeel(query: CatalogQuery, visitor: Visitor): Promise<Left | null> {
  if (query.words && (await gamesWith(query.words)) === null) return null;
  if (!query.words && !query.feel) return countLeft(sql, query);
  const [left, isMore] = await Promise.all([gamesThatFeel(query, visitor).then((only) => countLeft(sql, query, { only })), hasMoreThatFeel(query, visitor)]);
  return { ...left, isMore: left.isMore || (isMore && left.count > 0) };
}

export interface FoundByFeel {
  query: CatalogQuery;
  left: Left | null;
  globe: PlanetData | null;
  /** Some of them have a place on it. */
  hasPlaces: boolean;
}

/** Everything that a sentence finds, for the planet of all games. `first` are the games that belong into its middle, and otherwise those that fit best. */
export async function foundByFeel(mix: Mix, side: Side, visitor: Visitor, first: { id: number }[] = []): Promise<FoundByFeel> {
  const query = queryOf(mix, [], side);
  const [fit, left] = await Promise.all([calculateForPage("allOf", { mix }, visitor), leftByFeel(query, visitor)]);
  const having = query.words && new Set(await gamesThatFeel(query, visitor));
  const all = having ? [...new Set([...fit.filter((id) => having.has(id)), ...having])] : fit;
  const own = first.map(({ id }) => id);
  const ground = onPlanet([...new Set([...own, ...all])]);
  return { query, left, globe: ground && { ...ground, from: null }, hasPlaces: ground !== null && ground.first.length > 0 };
}
