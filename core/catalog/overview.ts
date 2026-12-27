import type { Database, Fragment } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import type { PLAY_MENU, Side } from "./query.ts";
import { scoreOf } from "./filter.ts";
import { bestFirst, cardColumns, type GameCard } from "./search.ts";
import { allSaid } from "./said.ts";

export interface FilterOption {
  name: string;
  slug: string;
  games: number;
}

export interface FilterOptions {
  genres: FilterOption[];
  themes: FilterOption[];
  platforms: FilterOption[];
  /** How many games each wish for company leaves. Only the catalog asks for it. */
  plays?: Record<keyof typeof PLAY_MENU, number>;
  /** How many games came out in each year since the first one. */
  years?: { first: number; games: number[] };
}

export async function getFilterOptions(sql: Database): Promise<FilterOptions> {
  const terms = await sql<(FilterOption & { kind: string })[]>`
    select distinct on (kind, name, slug) kind, name, slug, game_count as games from terms
    where kind in ('genre', 'theme', 'platform') and game_count > 0 and slug is not null
    order by kind, name, slug`;
  const of = (kind: string) => terms.filter((term) => term.kind === kind).map(({ kind: _, ...option }) => option);
  return { genres: allSaid("genre", of("genre")), themes: allSaid("theme", of("theme")), platforms: of("platform") };
}

/** Before that hardly anybody made any. */
const FIRST_YEAR = 1975;

export async function countYears(sql: Database, today = new Date()): Promise<{ first: number; games: number[] }> {
  const last = today.getFullYear();
  const counts = await sql<{ year: number; games: number }[]>`
    select extract(year from release_date)::int as year, count(*)::int as games from catalog
    where not erotic and release_date between ${`${FIRST_YEAR}-01-01`}::date and ${`${last}-12-31`}::date group by 1`;
  const games = Array.from({ length: last - FIRST_YEAR + 1 }, () => 0);
  for (const { year, games: many } of counts) games[year - FIRST_YEAR] = many;
  return { first: FIRST_YEAR, games };
}

/** The counts are from the last rebuild. They leave out erotic games, as the lists do that the start page leads to. */
export interface StartPage {
  games: number;
  /** Games that the chosen side has scored, or that have a score from both. */
  scored: number;
  /** The highest scores of that side. */
  highest: GameCard[];
  /** The highest scores from critics and players together, whichever side was chosen. */
  best: GameCard[];
  newest: GameCard[];
  popular: GameCard[];
}

const PER_LIST = 12;
/** The start page hangs these as a wall, which needs enough covers to fill one. */
const POPULAR = 24;
/** So many parts of one series are enough for one list. */
const OF_ONE_SERIES = 2;
/** What a list is chosen from. Four times as many leave enough when a series fills the top of it. */
const TO_CHOOSE_FROM = 4;
/** Types of a game that was there before. */
const OTHER_FORMS = [GAME_TYPE.port, GAME_TYPE.remake, GAME_TYPE.remaster, GAME_TYPE.expandedGame];
/** New releases need some interest, or the list is whatever was entered into IGDB this morning. */
const KNOWN = 5;

export async function getStartPage(sql: Database, side: Side = "both", today = new Date()): Promise<StartPage> {
  const day = today.toISOString().slice(0, 10);
  const highest = (from: Side) =>
    readMixed(sql, sql`${scoreOf(sql, from)} is not null and not c.erotic`, bestFirst(sql, from), PER_LIST);
  const [[count], best, ofSide, newest, popular] = await Promise.all([
    sql<{ games: number; scored: number }[]>`select games, ${sql(side)} as scored from catalog_counts`,
    highest("both"),
    side === "both" ? null : highest(side),
    sql<GameCard[]>`
      select ${cardColumns(sql)} from catalog c
      where c.release_date <= ${day}::date and c.release_precision = 'day' and c.popularity >= ${KNOWN} and not c.erotic
      order by c.release_date desc nulls last, c.popularity desc, c.game_id limit ${PER_LIST}`,
    readMixed(sql, sql`not c.erotic`, sql`c.popularity desc, c.game_id`, POPULAR),
  ]);
  return { ...count!, best: [...best], highest: [...(ofSide ?? best)], newest: [...newest], popular: [...popular] };
}

/**
 * The first games in an order, each in one form only and few of any series. The
 * start page is a look around: "The Last of Us" and its remaster are one idea,
 * and so are five Zeldas. The lists behind it have them all.
 */
async function readMixed(sql: Database, where: Fragment, order: Fragment, count: number): Promise<GameCard[]> {
  const games = await sql<(GameCard & { first: number; series: number[] })[]>`
    select ${cardColumns(sql)}, g.series_ids as series,
      case when g.type_id = any(${OTHER_FORMS}::int[]) then coalesce(g.parent_igdb_id, g.igdb_id) else g.igdb_id end as first
    from (select * from catalog c where ${where} order by ${order} limit ${count * TO_CHOOSE_FROM}) c
    join games g on g.id = c.game_id
    order by ${order}`;
  const forms = new Set<number>();
  const parts = new Map<number, number>();
  const chosen: GameCard[] = [];
  for (const { first, series, ...game } of games) {
    if (chosen.length === count) break;
    if (forms.has(first) || series.some((id) => (parts.get(id) ?? 0) >= OF_ONE_SERIES)) continue;
    forms.add(first);
    for (const id of series) parts.set(id, (parts.get(id) ?? 0) + 1);
    chosen.push(game);
  }
  return chosen;
}
