import type { Database, Fragment, Queryable } from "../db/client.ts";
import { type CatalogQuery, readCatalogQuery, type Side } from "./query.ts";
import { lastDayOf } from "./releases.ts";
import { canPlay } from "./ways.ts";
import { PC_PLATFORMS } from "../igdb/terms.ts";

export const HIGHEST: Record<Side, (sql: Queryable) => Fragment> = {
  both: (sql) => sql`c.score_rank`,
  critics: (sql) => sql`c.critics`,
  players: (sql) => sql`c.players`,
};
/** The score that a side gave. */
const SCORE_OF: Record<Side, (sql: Queryable) => Fragment> = { ...HIGHEST, both: (sql) => sql`c.combined` };

export const scoreOf = (sql: Queryable, side: Side): Fragment => SCORE_OF[side](sql);

/** Which games to look among: company, a platform and years. */
export type Within = Pick<CatalogQuery, "play" | "platform" | "from" | "to" | "upcoming">;

export interface Filter {
  where: Fragment;
  /** No more games than this can match. Zero also when a filter names something that doesn't exist. */
  mostGames: number;
}

export async function readFilter(sql: Database, query: CatalogQuery & { morePlatforms?: string[] }, today: Date): Promise<Filter> {
  const wanted = (["genre", "theme", "platform"] as const).flatMap((kind) =>
    query[kind] === null ? [] : [{ kind, slug: query[kind] }],
  );
  const conditions: Fragment[] = [sql`true`];
  let mostGames = Infinity;
  let platforms: number[] | undefined;
  if (wanted.length > 0) {
    // All the platforms share one overlap test, including when a way to play is chosen.
    const choices = [...wanted, ...(query.morePlatforms ?? []).map((slug) => ({ kind: "platform", slug }))];
    const terms = await sql<{ kind: string; id: number; games: number }[]>`
      select t.kind, t.id, t.game_count as games from terms t
      join jsonb_to_recordset(${sql.json(choices)}) as w(kind text, slug text) on w.kind = t.kind and w.slug = t.slug`;
    for (const { kind } of wanted) {
      // Several terms can share a slug, and any of them will do.
      const chosen = terms.filter((term) => term.kind === kind);
      mostGames = Math.min(mostGames, chosen.reduce((sum, term) => sum + term.games, 0));
      const ids = chosen.map((term) => term.id);
      if (kind === "platform" && query.play && query.play !== "alone") platforms = ids;
      else conditions.push(sql`${sql(`c.${kind}_ids`)} && ${ids}::int[]`);
    }
  }
  if (query.from !== null) conditions.push(sql`c.release_year >= ${query.from}`);
  if (query.to !== null) conditions.push(sql`c.release_year <= ${query.to}`);
  if (query.play !== null) conditions.push(canPlay(sql, query.play, query.perhaps, platforms));
  // An unknown age is no answer to this question, so those games stay away.
  if (query.age !== null) conditions.push(sql`c.age <= ${query.age}`);
  // Half a point less, because scores are shown rounded.
  if (query.score !== null) conditions.push(sql`${scoreOf(sql, query.side)} >= ${query.score - 0.5}::real`);
  if (query.upcoming) {
    // A vague date starts at the first day it can mean. A period already under way is uncertain.
    conditions.push(sql`c.release_date > ${today.toISOString().slice(0, 10)}::date and c.release_precision <> 'unknown'`);
    conditions.push(sql`c.player_votes = 0 and c.critic_votes = 0 and exists (select from games g where g.id = c.game_id and g.status_id is null)`);
  } else if (query.sort === "newest") {
    const day = today.toISOString().slice(0, 10);
    // The first condition says nothing new, but lets Postgres start at today in the index.
    conditions.push(sql`c.release_date <= ${day}::date`);
    conditions.push(sql`${lastDayOf(sql, sql`c.release_date`, sql`c.release_precision`)} <= ${day}::date`);
  }
  if (!query.erotic) conditions.push(sql`not c.erotic`);
  return { where: every(sql, conditions), mostGames };
}

/** What has to hold beside the filters of a query. */
export interface Beside {
  within?: Within | null;
  /** Only these games: what a query asks for in words is known outside of the database. */
  only?: number[] | null;
  /** Whether the chosen side, or both, have scored them. */
  scored?: boolean;
  /** Somebody has said which computer they have. Then a game that is known to have no version for one is left out, unless they ask for a platform: what they ask for wins. */
  forPc?: boolean;
}

const asksForPlatform = (...asked: (Pick<Within, "platform"> | null)[]): boolean => asked.some((one) => one?.platform);

/** Whether a game runs on somebody's own PC, or nobody knows where it runs. */
const runsOnPc = (sql: Queryable): Fragment => sql`(c.platform_ids = '{}' or c.platform_ids && ${PC_PLATFORMS}::int[])`;

/** The filters of a query, and what else has to hold. */
export async function readFilters(sql: Database, query: CatalogQuery, { within = null, only = null, scored, forPc = false }: Beside, today: Date): Promise<Filter> {
  // A platform can come from the menu and company from the sentence, or the other way round.
  if (within?.upcoming && query.sort === "newest") query = { ...query, sort: "popular" };
  const chosen = query.play && !query.platform && within?.platform ? { ...query, platform: within.platform } : query;
  const filters = await Promise.all([readFilter(sql, chosen, today), ...(within ? [readFilter(sql, { ...NO_FILTER, ...within, platform: within.platform ?? (within.play ? query.platform : null) }, today)] : [])]);
  if (only) filters.push({ where: sql`c.game_id = any(${only}::int[])`, mostGames: only.length });
  if (scored !== undefined) filters.push({ where: sql`${scoreOf(sql, query.side)} is ${scored ? sql`not null` : sql`null`}`, mostGames: Infinity });
  if (forPc && !asksForPlatform(query, within)) filters.push({ where: runsOnPc(sql), mostGames: Infinity });
  return { where: every(sql, filters.map(({ where }) => where)), mostGames: Math.min(...filters.map(({ mostGames }) => mostGames)) };
}

const NO_FILTER: CatalogQuery = { ...readCatalogQuery(new URLSearchParams()), erotic: true };

export const every = (sql: Queryable, conditions: Fragment[]): Fragment =>
  conditions.reduce((left, right) => sql`${left} and ${right}`);
