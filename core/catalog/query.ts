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
  return {
    text,
    genre: get("genre"),
    theme: get("theme"),
    platform: get("platform"),
    from: whole(params.get("from"), 1950, 2100),
    to: whole(params.get("to"), 1950, 2100),
    score: whole(params.get("score"), 1, 100),
    sort: isSort(sort) && (sort !== "relevance" || text !== "") ? sort : defaultSort(text),
    page: whole(params.get("page"), 1, Math.ceil(COUNT_LIMIT / PAGE_SIZE)) ?? 1,
    erotic: params.get("erotic") === "1",
    side: readSide(params),
  };
}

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
  for (const name of ["genre", "theme", "platform", "from", "to", "score"] as const) {
    if (query[name] !== null) params.set(name, String(query[name]));
  }
  if (query.sort !== defaultSort(query.text)) params.set("sort", query.sort);
  if (query.erotic) params.set("erotic", "1");
  if (query.side !== "both") params.set("side", query.side);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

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
