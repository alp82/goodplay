import { bestOfYears, sceneOf } from "../../core/catalog/charts.ts";
import type { FilterOptions } from "../../core/catalog/overview.ts";
import type { CatalogQuery } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { sql } from "../database.server.ts";
import { planet } from "../planet.server.ts";
import { findWished, gamesThatFeel } from "../wished.server.ts";
import { chosenWords, titleOf } from "./title.server.ts";

/** Games that nobody can say yet how good they are, however many there are. */
export interface Rest {
  games: GameCard[];
  total: number;
  hasMoreThanTotal: boolean;
}
const NO_REST: Rest = { games: [], total: 0, hasMoreThanTotal: false };

/** Where a game lies on the planet of all games, so that its cover can fly from there. */
const placesOf = (games: { id: number }[]): Record<number, number> => Object.fromEntries(games.flatMap(({ id }) => {
  const place = planet.shown?.index.get(id);
  return place === undefined ? [] : [[id, place]];
}));

/**
 * What Charts show for a query. Among the best ones stand only games with a
 * complete score. The others that somebody asked for come behind the last of
 * them, the best known first, and never with a place in the order.
 */
export async function readCharts(query: CatalogQuery, options: FilterOptions, request: Request) {
  const isBest = query.sort === "best";
  const isStart = query.page === 1;
  const [{ placed: _, ...scored }, unscored, years] = await Promise.all([
    findWished(query, request, { withPlaces: false, ...(isBest && { scored: true }) }),
    isBest ? findWished({ ...query, sort: query.text ? "relevance" : "popular", page: 1 }, request, { withPlaces: false, scored: false }) : null,
    isStart ? readYears(query, request) : [],
  ]);
  const rest: Rest = unscored && unscored.without === null ? { games: unscored.games, total: unscored.total, hasMoreThanTotal: unscored.hasMoreThanTotal } : NO_REST;
  // Letting go of something that was asked for is the last way out, and with games in the rest nobody needs it.
  const found = scored.without !== null && rest.total > 0 ? { ...scored, games: [], total: 0, hasMoreThanTotal: false, pageCount: 0, without: null } : scored;
  const isLast = query.page >= found.pageCount;
  const [first] = found.games;
  return {
    query, found, years, rest: isLast ? rest : NO_REST,
    count: { games: Math.max(found.total + rest.total, found.listed ?? 0), isMore: found.hasMoreThanTotal || rest.hasMoreThanTotal },
    title: titleOf(query, options), words: chosenWords(query.words),
    scene: first && isStart ? await sceneOf(sql, first.id) : null,
    places: placesOf([...found.games, ...(isLast ? rest.games : [])]),
  };
}

const readYears = async (query: CatalogQuery, request: Request) => bestOfYears(sql, query, { only: query.words || query.feel ? await gamesThatFeel(query, request) : null });
