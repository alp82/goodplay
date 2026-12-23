import type { Database } from "../db/client.ts";
import type { Side } from "./query.ts";
import { bestFirst, cardColumns, type GameCard, scoreOf } from "./search.ts";

export interface FilterOption {
  name: string;
  slug: string;
  games: number;
}

export interface FilterOptions {
  genres: FilterOption[];
  themes: FilterOption[];
  platforms: FilterOption[];
}

export async function getFilterOptions(sql: Database): Promise<FilterOptions> {
  const terms = await sql<(FilterOption & { kind: string })[]>`
    select distinct on (kind, name, slug) kind, name, slug, game_count as games from terms
    where kind in ('genre', 'theme', 'platform') and game_count > 0 and slug is not null
    order by kind, name, slug`;
  const of = (kind: string) => terms.filter((term) => term.kind === kind).map(({ kind: _, ...option }) => option);
  return { genres: of("genre"), themes: of("theme"), platforms: of("platform") };
}

/** The counts leave out erotic games, as the lists do that the start page leads to. */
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
/** New releases need some interest, or the list is whatever was entered into IGDB this morning. */
const KNOWN = 5;

export async function getStartPage(sql: Database, side: Side = "both", today = new Date()): Promise<StartPage> {
  const day = today.toISOString().slice(0, 10);
  const highest = (side: Side) => sql<GameCard[]>`
    select ${cardColumns(sql)} from catalog c
    where ${scoreOf(sql, side)} is not null and not c.erotic
    order by ${bestFirst(sql, side)} limit ${PER_LIST}`;
  const [[count], best, ofSide, newest, popular] = await Promise.all([
    sql<{ games: number; scored: number }[]>`
      select count(*)::int as games, count(${scoreOf(sql, side)})::int as scored from catalog c where not erotic`,
    highest("both"),
    side === "both" ? null : highest(side),
    sql<GameCard[]>`
      select ${cardColumns(sql)} from catalog c
      where c.release_date <= ${day}::date and c.release_precision = 'day' and c.popularity >= ${KNOWN} and not c.erotic
      order by c.release_date desc nulls last, c.popularity desc, c.game_id limit ${PER_LIST}`,
    sql<GameCard[]>`
      select ${cardColumns(sql)} from catalog c where not c.erotic
      order by c.popularity desc, c.game_id limit ${POPULAR}`,
  ]);
  return { ...count!, best: [...best], highest: [...(ofSide ?? best)], newest: [...newest], popular: [...popular] };
}
