import { type CatalogQuery, readCatalogQuery, type Sort, writeCatalogQuery } from "../../core/catalog/query.ts";

/** How a page stands in an address: "All games" and Charts ask for games with the same names, and begin with another order. */
export interface Address {
  base: string;
  read: (params: URLSearchParams) => CatalogQuery;
  write: (query: CatalogQuery) => string;
}

/** The orders of Charts. For a text that somebody has typed there is also how well a game fits it. */
export const ORDERS = { best: "Best", popular: "Most popular", newest: "Newest", name: "A to Z" } as const satisfies Partial<Record<Sort, string>>;
export type Order = keyof typeof ORDERS;
const isOrder = (sort: string | null): sort is Order => sort !== null && Object.hasOwn(ORDERS, sort);

export const CHARTS: Address = {
  base: "/charts",
  read(params) {
    const sort = params.get("sort");
    return { ...readCatalogQuery(params), sort: isOrder(sort) ? sort : "best" };
  },
  write(query) {
    // The usual order of the list of all games isn't written, and here another one is the usual one.
    const params = writeCatalogQuery({ ...query, sort: query.text ? "relevance" : "popular" });
    if (query.sort !== "best" && isOrder(query.sort)) params.set("sort", query.sort);
    return params.size > 0 ? `${CHARTS.base}?${params}` : CHARTS.base;
  },
};
