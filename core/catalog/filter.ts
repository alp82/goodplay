import type { Database, Fragment, Queryable } from "../db/client.ts";
import { type CatalogQuery, readCatalogQuery, type Side } from "./query.ts";
import { lastDayOf } from "./releases.ts";
import { canPlay } from "./ways.ts";

export const HIGHEST: Record<Side, (sql: Queryable) => Fragment> = {
  both: (sql) => sql`c.score_rank`,
  critics: (sql) => sql`c.critics`,
  players: (sql) => sql`c.players`,
};
/** The score that a side gave. */
const SCORE_OF: Record<Side, (sql: Queryable) => Fragment> = { ...HIGHEST, both: (sql) => sql`c.combined` };

export const scoreOf = (sql: Queryable, side: Side): Fragment => SCORE_OF[side](sql);

/** Which games to look among: company, a platform and years. */
export type Within = Pick<CatalogQuery, "play" | "platform" | "from" | "to">;

export interface Filter {
  where: Fragment;
  /** No more games than this can match. Zero also when a filter names something that doesn't exist. */
  mostGames: number;
}

export async function readFilter(sql: Database, query: CatalogQuery, today: Date): Promise<Filter> {
  const wanted = (["genre", "theme", "platform"] as const).flatMap((kind) =>
    query[kind] === null ? [] : [{ kind, slug: query[kind] }],
  );
  const conditions: Fragment[] = [sql`true`];
  let mostGames = Infinity;
  if (wanted.length > 0) {
    const terms = await sql<{ kind: string; id: number; games: number }[]>`
      select t.kind, t.id, t.game_count as games from terms t
      join jsonb_to_recordset(${sql.json(wanted)}) as w(kind text, slug text) on w.kind = t.kind and w.slug = t.slug`;
    for (const { kind } of wanted) {
      // Several terms can share a slug, and any of them will do.
      const chosen = terms.filter((term) => term.kind === kind);
      mostGames = Math.min(mostGames, chosen.reduce((sum, term) => sum + term.games, 0));
      conditions.push(sql`${sql(`c.${kind}_ids`)} && ${chosen.map((term) => term.id)}::int[]`);
    }
  }
  if (query.from !== null) conditions.push(sql`c.release_year >= ${query.from}`);
  if (query.to !== null) conditions.push(sql`c.release_year <= ${query.to}`);
  if (query.play !== null) conditions.push(canPlay(sql, query.play, query.perhaps));
  // Half a point less, because scores are shown rounded.
  if (query.score !== null) conditions.push(sql`${scoreOf(sql, query.side)} >= ${query.score - 0.5}::real`);
  if (query.sort === "newest") {
    const day = today.toISOString().slice(0, 10);
    // The first condition says nothing new, but lets Postgres start at today in the index.
    conditions.push(sql`c.release_date <= ${day}::date`);
    conditions.push(sql`${lastDayOf(sql, sql`c.release_date`, sql`c.release_precision`)} <= ${day}::date`);
  }
  if (!query.erotic) conditions.push(sql`not c.erotic`);
  return { where: every(sql, conditions), mostGames };
}

/** The filters of a query, and what else has to hold. */
export async function readFilters(sql: Database, query: CatalogQuery, within: Within | null, today: Date): Promise<Filter> {
  const own = readFilter(sql, query, today);
  if (!within) return own;
  const [{ where, mostGames }, other] = await Promise.all([own, readFilter(sql, { ...NO_FILTER, ...within }, today)]);
  return { where: sql`${where} and ${other.where}`, mostGames: Math.min(mostGames, other.mostGames) };
}

const NO_FILTER: CatalogQuery = { ...readCatalogQuery(new URLSearchParams()), erotic: true };

export const every = (sql: Queryable, conditions: Fragment[]): Fragment =>
  conditions.reduce((left, right) => sql`${left} and ${right}`);
