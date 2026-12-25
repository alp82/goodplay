import { type CatalogQuery, readCatalogQuery, writeCatalogQuery } from "../catalog/query.ts";

/** Games that a search can start from. More of them have little left in common. */
export const MOST_START_GAMES = 5;
/** Wishes of one kind in one search. */
export const MOST_WISHES = 12;

/** How far to go with a wish: only a little, or all the way. A wish without one is between them. */
export type Degree = "little" | "lots";

/**
 * How a wish is named in a link, from the strictest to the mildest one, so
 * that the stricter of two about one thing counts.
 */
const AMOUNTS = [
  { name: "never", side: "never", degree: null },
  { name: "hardly", side: "less", degree: "lots" },
  { name: "less", side: "less", degree: null },
  { name: "slightly", side: "less", degree: "little" },
  { name: "lots", side: "more", degree: "lots" },
  { name: "more", side: "more", degree: null },
  { name: "bit", side: "more", degree: "little" },
] as const;
type Side = (typeof AMOUNTS)[number]["side"];

/**
 * What someone wants to play. Every part of it lives in the URL, as in the
 * catalog: `like=12&more=think.logic&more=world.places.ship&less=fight.amount&never=feel.fear`.
 * How far to go is in the name: `lots=` and `bit=` are kinds of more,
 * `slightly=` and `hardly=` are kinds of less.
 */
export interface FeelQuery extends Omit<CatalogQuery, "text" | "sort" | "words" | "feel"> {
  /** Games to start from, by their number in the catalog. */
  like: number[];
  /**
   * Addresses of aspects to have. For a score that means a lot of it, and with
   * start games: more of it than they have. A game without it fits less well.
   */
  more: string[];
  /**
   * Addresses of aspects to have less of. For a score that means little of it,
   * and with start games: less than they have. A game with it fits less well.
   */
  less: string[];
  /** Addresses of aspects that shut a game out. When nobody could judge one, the game stays and says so. */
  never: string[];
  /**
   * How far to go, by address, for those in `more` and `less` that aren't in between.
   * - more and lots: "a lot of". It should be what the game is about, and it weighs more than other wishes.
   * - more and little: "a bit of". It is there, and not the main thing. With start games: a bit more than they have.
   * - less and little: "a little less". It may be there, as long as it isn't the main thing. With start games: a bit less than they have.
   * - less and lots: "hardly any", however much the start games have.
   */
  degrees?: Record<string, Degree>;
}

/** How an aspect is named in a link and in what a browser keeps: `feel.tension`, or `world.places.castle`. */
export const ASPECT_ADDRESS = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/;

/** Reads a search from the URL. Whatever makes no sense is left out rather than refused. */
export function readFeelQuery(params: URLSearchParams): FeelQuery {
  const { text: _, sort: __, words: ___, feel: ____, ...filters } = readCatalogQuery(params);
  const several = (name: string) => [...new Set(params.getAll(name).flatMap((value) => value.split(",")))];
  // Who asks for a thing in two ways gets the stricter one.
  const chosen = new Map<string, (typeof AMOUNTS)[number]>();
  for (const amount of AMOUNTS) for (const address of several(amount.name)) if (ASPECT_ADDRESS.test(address) && !chosen.has(address)) chosen.set(address, amount);
  // The order of the link is the order in which somebody asked.
  const asked = [...new Set([...params].flatMap(([name, value]) => value.split(",").filter((address) => chosen.get(address)?.name === name)))];
  const wishes = (side: Side) => asked.filter((address) => chosen.get(address)!.side === side).slice(0, MOST_WISHES);
  const [more, less, never] = [wishes("more"), wishes("less"), wishes("never")];
  return {
    ...filters,
    like: several("like").filter((id) => /^[1-9]\d{0,8}$/.test(id)).map(Number).slice(0, MOST_START_GAMES),
    more, less, never,
    degrees: Object.fromEntries([...more, ...less].flatMap((address) => {
      const { degree } = chosen.get(address)!;
      return degree === null ? [] : [[address, degree] as const];
    })),
  };
}

/** Writes a search as URL parameters, leaving out what is the default anyway. */
export function writeFeelQuery({ like, more, less, never, degrees = {}, ...filters }: FeelQuery): URLSearchParams {
  const params = new URLSearchParams();
  for (const id of like) params.append("like", String(id));
  const nameOf = (side: Side, address: string) => AMOUNTS.find((amount) => amount.side === side && amount.degree === (degrees[address] ?? null))!.name;
  for (const address of more) params.append(nameOf("more", address), address);
  for (const address of less) params.append(nameOf("less", address), address);
  for (const address of never) params.append("never", address);
  for (const [name, value] of writeCatalogQuery({ ...filters, text: "", sort: "popular", words: null, feel: null })) params.append(name, value);
  return params;
}

/** Nothing is asked for yet. Filters alone are a matter for the catalog. */
export function isEmptyFeelQuery({ like, more, less, never }: FeelQuery): boolean {
  return like.length + more.length + less.length + never.length === 0;
}
