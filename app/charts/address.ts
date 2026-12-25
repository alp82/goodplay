import { type CatalogQuery, catalogPath, readCatalogQuery, type Sort, writeCatalogQuery } from "../../core/catalog/query.ts";

/** How a page stands in an address: "All games" and "Top games" ask for games with the same names, and begin with another order. */
export interface Address {
  base: string;
  read: (params: URLSearchParams) => CatalogQuery;
  write: (query: CatalogQuery) => string;
}

export const GAMES: Address = { base: "/games", read: readCatalogQuery, write: catalogPath };

/** The orders of "Top games". How well a game fits is one of them only for a text that somebody has typed. */
const ORDERS: Record<Sort, string> = { best: "Best", popular: "Most popular", newest: "Newest", name: "A to Z", relevance: "Best match" };
const isOrder = (sort: string | null): sort is Sort => sort !== null && Object.hasOwn(ORDERS, sort);
export const ordersFor = ({ text }: Pick<CatalogQuery, "text">): [sort: Sort, name: string][] => (Object.entries(ORDERS) as [Sort, string][]).filter(([sort]) => sort !== "relevance" || text !== "");

export const CHARTS: Address = {
  base: "/top-games",
  read(params) {
    const [query, sort] = [readCatalogQuery(params), params.get("sort")];
    return { ...query, sort: isOrder(sort) && (sort !== "relevance" || query.text !== "") ? sort : "best" };
  },
  write(query) {
    // The usual order of the list of all games isn't written, and here another one is the usual one.
    const params = writeCatalogQuery({ ...query, sort: query.text ? "relevance" : "popular" });
    if (query.sort !== "best" && (query.sort !== "relevance" || query.text !== "")) params.set("sort", query.sort);
    return params.size > 0 ? `${CHARTS.base}?${params}` : CHARTS.base;
  },
};

/**
 * "All games" had a list below its planet, in several orders and with many
 * pages, and before that it had nothing but the list. Such an address leads to
 * the same games in the same order there. Null for one that the planet shows.
 */
export function movedToCharts(query: CatalogQuery): string | null {
  const isPlanet = query.page === 1 && !query.perhaps && query.sort === (query.text ? "relevance" : "popular");
  return isPlanet ? null : CHARTS.write(query);
}
