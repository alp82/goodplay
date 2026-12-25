export const PAGE_SIZE = 24;
/** Results beyond this many are not counted or paged through. A filter gets there faster. */
export const COUNT_LIMIT = 10_000;
const MAX_TEXT = 100;

export const SORTS = {
  relevance: "Best match",
  popular: "Most popular",
  best: "Highest score",
  newest: "Newest releases",
  name: "Name",
} as const;

export type Sort = keyof typeof SORTS;

/** Whose scores decide how big a cover is, what "highest" means and which games reach a lowest score. */
export const SIDES = { critics: "Critics", both: "Both", players: "Players" } as const;

export type Side = keyof typeof SIDES;

/**
 * With whom somebody wants to play: the few wishes that people have, and not
 * everything that is known. The first words are for the menu, which stands in
 * a row with others on a phone. The second name the list.
 */
export const PLAYS = {
  alone: ["Alone", "To play alone"],
  "two-on-one-screen": ["Two on one screen", "For two on one screen"],
  "four-on-one-screen": ["Four on one screen", "For four on one screen"],
  "two-online": ["Two online", "For two online"],
  "four-online": ["Four online", "For four online"],
  "many-online": ["Many others online", "With many others online"],
} as const;

export type Play = keyof typeof PLAYS;

/** What the catalog page shows. Every part of it lives in the URL. */
export interface CatalogQuery {
  text: string;
  /** Slugs, so a link stays readable. */
  genre: string | null;
  theme: string | null;
  platform: string | null;
  from: number | null;
  to: number | null;
  /** The lowest score to show, 0 to 100. */
  score: number | null;
  play: Play | null;
  /** Instead of the games that can be played that way, those of which nobody says so, and nobody the opposite. */
  perhaps: boolean;
  sort: Sort;
  page: number;
  erotic: boolean;
  side: Side;
}

/** Reads a query from the URL. Whatever makes no sense is left out rather than refused. */
export function readCatalogQuery(params: URLSearchParams): CatalogQuery {
  // Postgres can't take a null character, and no name has one.
  const get = (name: string) => params.get(name)?.replaceAll("\0", "") || null;
  const text = (get("q") ?? "").trim().slice(0, MAX_TEXT);
  const sort = params.get("sort");
  const play = readPlay(params);
  return {
    text,
    genre: get("genre"),
    theme: get("theme"),
    platform: get("platform"),
    from: whole(params.get("from"), 1950, 2100),
    to: whole(params.get("to"), 1950, 2100),
    score: whole(params.get("score"), 1, 100),
    play,
    perhaps: params.get("perhaps") === "1" && canBeUnknown(play),
    sort: isSort(sort) && (sort !== "relevance" || text !== "") ? sort : defaultSort(text),
    page: whole(params.get("page"), 1, Math.ceil(COUNT_LIMIT / PAGE_SIZE)) ?? 1,
    erotic: params.get("erotic") === "1",
    side: readSide(params),
  };
}

export function readPlay(params: URLSearchParams): Play | null {
  const play = params.get("play");
  return play !== null && Object.hasOwn(PLAYS, play) ? (play as Play) : null;
}

/** IGDB has a word of its own for one online world with many others, so a game without it has none. */
export const canBeUnknown = (play: Play | null): boolean => play !== null && play !== "many-online";

/** The side someone picked. It stands in the address of every page with a wall. */
export function readSide(params: URLSearchParams): Side {
  const side = params.get("side");
  return side !== null && Object.hasOwn(SIDES, side) ? (side as Side) : "both";
}

/** The same address with another side. "Both" is the usual one, so it isn't written. */
export function withSide(address: string, side: Side): string {
  const [path, search] = address.split("?", 2) as [string, string?];
  const params = new URLSearchParams(search);
  if (side === "both") params.delete("side");
  else params.set("side", side);
  return params.size > 0 ? `${path}?${params}` : path;
}

/** Writes a query as URL parameters, leaving out what is the default anyway. */
export function writeCatalogQuery(query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.text) params.set("q", query.text);
  for (const name of ["play", "genre", "theme", "platform", "from", "to", "score"] as const) {
    if (query[name] !== null) params.set(name, String(query[name]));
  }
  if (query.perhaps) params.set("perhaps", "1");
  if (query.sort !== defaultSort(query.text)) params.set("sort", query.sort);
  if (query.erotic) params.set("erotic", "1");
  if (query.side !== "both") params.set("side", query.side);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

/** The first page of a query with something else in it. Without a text nothing can be sorted by how well it fits. */
export function changed(query: CatalogQuery, change: Partial<CatalogQuery>): CatalogQuery {
  const next = { ...query, page: 1, ...change };
  const isUsual = query.sort === defaultSort(query.text) && change.sort === undefined;
  return { ...next, sort: isUsual || (next.sort === "relevance" && next.text === "") ? defaultSort(next.text) : next.sort, perhaps: next.play === query.play && next.perhaps };
}

/** Whether somebody looks for certain games. Another order alone finds all of them. */
export const looksFor = ({ text, genre, theme, platform, from, to, score, play }: CatalogQuery): boolean => text !== "" || [genre, theme, platform, from, to, score, play].some((filter) => filter !== null);

export function catalogPath(query: CatalogQuery): string {
  const params = writeCatalogQuery(query).toString();
  return params ? `/games?${params}` : "/games";
}

function defaultSort(text: string): Sort {
  return text ? "relevance" : "popular";
}

function isSort(value: string | null): value is Sort {
  return value !== null && Object.hasOwn(SORTS, value);
}

function whole(value: string | null, low: number, high: number): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return number >= low && number <= high ? number : null;
}
