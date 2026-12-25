import type { Database } from "../db/client.ts";
import type { Scene } from "../igdb/scene.ts";
import { type Beside, readFilters } from "./filter.ts";
import { type CatalogQuery, COUNT_LIMIT, looksFor } from "./query.ts";
import { bestFirst } from "./search.ts";

/** The first game of a year. */
export interface YearBest {
  year: number;
  id: number;
  coverImageId: string | null;
}

const FIRST_YEAR = 1970;
/** Below this a year's most popular game is one that nobody knows. */
const KNOWN = 5;

/**
 * The first game of each year among those that a query finds, the newest year
 * first. Without a complete score a game wins no year. The years that the query
 * itself names don't count, because this is how somebody gets to the others.
 */
export async function bestOfYears(sql: Database, query: CatalogQuery, { only = null }: Pick<Beside, "only"> = {}, today = new Date()): Promise<YearBest[]> {
  const isKnown = query.sort === "popular";
  const { where, mostGames } = await readFilters(sql, { ...query, text: "", from: null, to: null, sort: isKnown ? "popular" : "best" }, { only, ...(!isKnown && { scored: true }) }, today);
  if (mostGames === 0) return [];
  return [...(await sql<YearBest[]>`
    select distinct on (c.release_year) c.release_year as year, c.game_id as id, c.cover_image_id as "coverImageId"
    from catalog c
    where ${where} and c.release_year between ${FIRST_YEAR} and ${today.getUTCFullYear()} ${isKnown ? sql`and c.popularity >= ${KNOWN}` : sql``}
    order by c.release_year desc, ${isKnown ? sql`c.popularity desc, c.game_id` : bestFirst(sql, query.side)}`)];
}

/** The wide picture of a game, for behind the top of a page. */
export async function sceneOf(sql: Database, gameId: number): Promise<Scene | null> {
  const [scene] = await sql<Scene[]>`
    select scene_image_id as "imageId", scene_kind as kind, scene_width as width, scene_height as height
    from games where id = ${gameId} and scene_image_id is not null`;
  return scene ?? null;
}

/** How many games a query leaves. */
export interface Left {
  count: number;
  /** There are more, but nobody counted them. */
  isMore: boolean;
}
export async function countLeft(sql: Database, query: CatalogQuery, { only = null }: Pick<Beside, "only"> = {}, today = new Date()): Promise<Left> {
  // The last rebuild has counted all of them.
  if (only === null && !looksFor(query)) {
    const [all] = await sql<{ count: number }[]>`select games as count from catalog_counts`;
    return { count: all?.count ?? 0, isMore: false };
  }
  const { where, mostGames } = await readFilters(sql, { ...query, text: "", sort: "popular" }, { only }, today);
  if (mostGames === 0) return { count: 0, isMore: false };
  const [counted] = await sql<{ count: number }[]>`select count(*)::int as count from (select from catalog c where ${where} limit ${COUNT_LIMIT + 1}) counted`;
  const count = counted?.count ?? 0;
  return { count: Math.min(count, COUNT_LIMIT), isMore: count > COUNT_LIMIT };
}

/** Which of these games a query lets through. Its order and its text say nothing about that. */
export async function passing(sql: Database, query: CatalogQuery, ids: number[], today = new Date()): Promise<number[]> {
  const { where } = await readFilters(sql, { ...query, text: "", sort: "popular" }, { only: ids }, today);
  return (await sql<{ id: number }[]>`select c.game_id as id from catalog c where ${where}`).map(({ id }) => id);
}
