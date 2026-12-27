import type { Database, Fragment } from "../db/client.ts";
import type { Scene } from "../igdb/scene.ts";
import { type Beside, readFilters } from "./filter.ts";
import { type CatalogQuery, COUNT_LIMIT, looksFor, readCatalogQuery } from "./query.ts";
import type { Computer } from "../computer/index.ts";
import { computerFirst, type Groups, groupByComputer } from "./computer.ts";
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

/** Beside the filters: only these games, and the computer that they have to run on. */
interface Among extends Pick<Beside, "only"> {
  computer?: Computer | null;
}

/**
 * The first game of each year among those that a query finds, the newest year
 * first. Without a complete score a game wins no year. The years that the query
 * itself names don't count, because this is how somebody gets to the others.
 * With a computer it is the game that the year's own list begins with there.
 */
export async function bestOfYears(sql: Database, query: CatalogQuery, { only = null, computer }: Among = {}, today = new Date()): Promise<YearBest[]> {
  const isKnown = query.sort === "popular";
  const { where, mostGames } = await readFilters(sql, { ...query, text: "", from: null, to: null, sort: isKnown ? "popular" : "best" }, { only, forPc: !!computer, ...(!isKnown && { scored: true }) }, today);
  if (mostGames === 0) return [];
  const groups = computer ? await groupByComputer(sql, computer) : undefined;
  const known = sql`c.popularity >= ${KNOWN}`;
  const order = computerFirst(sql, groups, isKnown ? sql`c.popularity desc, c.game_id` : bestFirst(sql, query.side));
  const firstOf = async (which: Fragment) => [...(await sql<(YearBest & { isKnown: boolean })[]>`
    select distinct on (c.release_year) c.release_year as year, c.game_id as id, c.cover_image_id as "coverImageId", ${known} as "isKnown"
    from catalog c
    where ${where} and c.release_year between ${FIRST_YEAR} and ${today.getUTCFullYear()} and ${which}
    order by c.release_year desc, ${order}`)];
  const found = !isKnown ? await firstOf(sql`true`) : groups ? await mostPopular(groups) : await firstOf(known);
  return found.map(({ isKnown: _, ...one }) => one);

  /**
   * What runs comes first in a year, also when hardly anybody knows it, as long as somebody knows another game
   * of that year. Few games are known to run, so nearly all years are found among those, and only for the rest
   * all of their games are put in order.
   */
  async function mostPopular({ well, enough }: Groups) {
    const running = (await firstOf(sql`c.game_id = any(${[...well, ...enough]}::int[])`)).filter((one) => one.isKnown);
    const left = sql`c.release_year <> all(${running.map(({ year }) => year)}::int[])`;
    const others = await firstOf(sql`${left} and c.release_year = any(array(select distinct c.release_year from catalog c where ${where} and ${known} and ${left}))`);
    return [...running, ...others].toSorted((a, b) => b.year - a.year);
  }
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
export async function countLeft(sql: Database, query: CatalogQuery, { only = null, forPc = false }: Pick<Beside, "only" | "forPc"> = {}, today = new Date()): Promise<Left> {
  // The last rebuild has counted all of them.
  if (only === null && !forPc && !looksFor(query)) {
    const [all] = await sql<{ count: number }[]>`select games as count from catalog_counts`;
    return { count: all?.count ?? 0, isMore: false };
  }
  const { where, mostGames } = await readFilters(sql, { ...query, text: "", sort: "popular" }, { only, forPc }, today);
  if (mostGames === 0) return { count: 0, isMore: false };
  const [counted] = await sql<{ count: number }[]>`select count(*)::int as count from (select from catalog c where ${where} limit ${COUNT_LIMIT + 1}) counted`;
  const count = counted?.count ?? 0;
  return { count: Math.min(count, COUNT_LIMIT), isMore: count > COUNT_LIMIT };
}

/** How many games there are for somebody's own PC, whichever that is. All are counted, so ask once for many. */
export async function countForPc(sql: Database): Promise<number> {
  const { where } = await readFilters(sql, readCatalogQuery(new URLSearchParams()), { forPc: true }, new Date());
  const [counted] = await sql<{ count: number }[]>`select count(*)::int as count from catalog c where ${where}`;
  return counted?.count ?? 0;
}

/** Which of these games a query lets through. Its order and its text say nothing about that. */
export async function passing(sql: Database, query: CatalogQuery, ids: number[], { forPc = false, today = new Date() }: Pick<Beside, "forPc"> & { today?: Date } = {}): Promise<number[]> {
  const { where } = await readFilters(sql, { ...query, text: "", sort: "popular" }, { only: ids, forPc }, today);
  return (await sql<{ id: number }[]>`select c.game_id as id from catalog c where ${where}`).map(({ id }) => id);
}
