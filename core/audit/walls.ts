import { getFilterOptions, getStartPage } from "../catalog/overview.ts";
import { type CatalogQuery, readCatalogQuery, SIDES, type Side } from "../catalog/query.ts";
import { findGames, type GameCard } from "../catalog/search.ts";
import type { Database } from "../db/client.ts";
import { GAME_STATUS } from "../igdb/terms.ts";
import type { Fault } from "./faults.ts";

/** One wall that somebody sees without asking for anything odd. */
export interface Hung {
  wall: string;
  games: GameCard[];
}

const AT_ONCE = 3;
const PLATFORMS = 30;
const DECADES = [1970, 1980, 1990, 2000, 2010, 2020];
/** So many parts of one series beside each other look like a shelf of that series, not like a catalog. */
const IN_A_ROW = 4;

/** The start page and the first page of every filter, by popularity and by score. */
export async function readWalls(sql: Database, today = new Date()): Promise<Hung[]> {
  const options = await getFilterOptions(sql);
  const platforms = options.platforms.toSorted((a, b) => b.games - a.games).slice(0, PLATFORMS);
  const filters: Record<string, string>[] = [
    {},
    ...options.genres.map(({ slug }) => ({ genre: slug })),
    ...options.themes.map(({ slug }) => ({ theme: slug })),
    ...platforms.map(({ slug }) => ({ platform: slug })),
    ...DECADES.map((from) => ({ from: String(from), to: String(from + 9) })),
  ];
  const lists: Record<string, string>[] = [
    ...filters.flatMap((filter) => [filter, { ...filter, sort: "best" }]),
    { sort: "best", side: "critics" }, { sort: "best", side: "players" }, { sort: "newest" },
  ];
  const walls: Hung[] = [];
  for (const side of Object.keys(SIDES) as Side[]) {
    const { popular, highest, newest } = await getStartPage(sql, side, today);
    walls.push({ wall: `start page, highest scores (${side})`, games: highest });
    if (side === "both") walls.push({ wall: "start page", games: popular }, { wall: "start page, just out", games: newest });
  }
  const queries = lists.map((list): [string, CatalogQuery] => [
    Object.values(list).join(" ") || "all games", readCatalogQuery(new URLSearchParams(list)),
  ]);
  const found: Hung[] = [];
  const waiting = [...queries.entries()];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [index, [wall, query]] = next;
      found[index] = { wall, games: (await findGames(sql, query, today)).games };
    }
  }));
  return [...walls, ...found];
}

interface Facts {
  id: number;
  erotic: boolean;
  cancelled: boolean;
  first: number;
  series: number[];
}

/** What doesn't belong on a wall that nobody asked to be odd. */
export async function findWallFaults(sql: Database, walls: Hung[]): Promise<Fault[]> {
  const ids = [...new Set(walls.flatMap(({ games }) => games.map(({ id }) => id)))];
  const rows = await sql<Facts[]>`
    select c.game_id as id, c.erotic, g.status_id is not distinct from ${GAME_STATUS.cancelled} as cancelled,
      coalesce(first.id, g.id) as first, g.series_ids as series
    from catalog c join games g on g.id = c.game_id left join games first on first.igdb_id = g.parent_igdb_id
    where c.game_id = any(${ids}::int[])`;
  const facts = new Map(rows.map((row) => [row.id, row]));
  const hung = walls.flatMap(({ wall, games }) => {
    const all = games.flatMap((game) => {
      const own = facts.get(game.id);
      return own ? [{ wall, game, facts: own }] : [];
    });
    return all.map((one, index) => ({ ...one, before: all.slice(0, index) }));
  });
  const count = (key: string, wrong: (one: (typeof hung)[number]) => boolean): Fault => {
    const found = hung.filter(wrong);
    return { key, count: found.length, examples: found.slice(0, 5).map(({ wall, game }) => ({ what: `${game.name} (${game.releaseYear ?? "?"}, ${game.id})`, why: `on "${wall}"` })) };
  };
  return [
    count("wall-erotic", (one) => one.facts.erotic),
    count("wall-cancelled", (one) => one.facts.cancelled),
    count("wall-no-cover", (one) => one.game.coverImageId === null),
    count("wall-twice", ({ facts: own, before }) => before.some((other) => other.facts.first === own.first)),
    count("wall-series", ({ facts: own, before }) => {
      const beside = before.slice(1 - IN_A_ROW);
      return beside.length === IN_A_ROW - 1 && own.series.some((series) => beside.every((other) => other.facts.series.includes(series)));
    }),
  ];
}
