import { type CatalogQuery, readCatalogQuery, writeCatalogQuery } from "../catalog/query.ts";

/** Games that a search can start from. More of them have little left in common. */
export const MOST_START_GAMES = 5;
/** Wishes in one search, those for more and those for less counted apart. */
export const MOST_WISHES = 12;

/**
 * What someone wants to play. Every part of it lives in the URL, as in the
 * catalog: `like=12&more=think.logic&more=world.places.ship&less=fight.amount`.
 */
export interface FeelQuery extends Omit<CatalogQuery, "text" | "sort"> {
  /** Games to start from, by their number in the catalog. */
  like: number[];
  /**
   * Addresses of aspects to have. For a score that means a lot of it, and with
   * start games: more of it than they have. A flag or a choice has to be there.
   */
  more: string[];
  /**
   * Addresses of aspects to have less of. For a score that means little of it,
   * and with start games: less than they have. A flag or a choice must not be there.
   */
  less: string[];
}

const ADDRESS = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/;

/** Reads a search from the URL. Whatever makes no sense is left out rather than refused. */
export function readFeelQuery(params: URLSearchParams): FeelQuery {
  const { text: _, sort: __, ...filters } = readCatalogQuery(params);
  const several = (name: string) => [...new Set(params.getAll(name).flatMap((value) => value.split(",")))];
  const less = several("less").filter((address) => ADDRESS.test(address)).slice(0, MOST_WISHES);
  return {
    ...filters,
    like: several("like").filter((id) => /^[1-9]\d{0,8}$/.test(id)).map(Number).slice(0, MOST_START_GAMES),
    more: several("more").filter((address) => ADDRESS.test(address) && !less.includes(address)).slice(0, MOST_WISHES),
    less,
  };
}

/** Writes a search as URL parameters, leaving out what is the default anyway. */
export function writeFeelQuery({ like, more, less, ...filters }: FeelQuery): URLSearchParams {
  const params = new URLSearchParams();
  for (const id of like) params.append("like", String(id));
  for (const address of more) params.append("more", address);
  for (const address of less) params.append("less", address);
  for (const [name, value] of writeCatalogQuery({ ...filters, text: "", sort: "popular" })) params.append(name, value);
  return params;
}

/** Nothing is asked for yet. Filters alone are a matter for the catalog. */
export function isEmptyFeelQuery({ like, more, less }: FeelQuery): boolean {
  return like.length + more.length + less.length === 0;
}
