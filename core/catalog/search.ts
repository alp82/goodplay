import type { Database, Fragment, Queryable } from "../db/client.ts";
import type { ScoreState } from "../scoring/score.ts";
import { normalizeName } from "./names.ts";
import { type CatalogQuery, COUNT_LIMIT, PAGE_SIZE, type Side, type Sort } from "./query.ts";
import { lastDayOf } from "./releases.ts";
import { type Reading, readingsOf } from "./spelling.ts";

/** With at least this many games found, no further interpretation of the text is tried. */
const ENOUGH = 10;
/** How much a name must look like the whole text to be found by that alone. 1 is the same, 0 has nothing in common. */
const LOOKS_ALIKE = 0.5;
const MAX_WORDS = 8;
/** Shorter text without its spaces is the beginning of too many names. */
const SHORTEST_JOINED = 4;
/** Sorts after every name that begins with the same letters. */
const AFTER_ALL_LETTERS = "\u{10FFFF}";
/** A filter that leaves fewer games than this is applied before sorting. */
const FEW_GAMES = 10_000;

export interface GameCard {
  id: number;
  name: string;
  slug: string;
  typeId: number;
  coverImageId: string | null;
  releaseLabel: string | null;
  releaseYear: number | null;
  scoreState: ScoreState | "none";
  combined: number | null;
  critics: number | null;
  players: number | null;
  criticVotes: number;
  playerVotes: number;
}

export interface CatalogResult extends GameCard {
  /** The other name that was found, when it wasn't the game's own. */
  matchedName: string | null;
}

export interface CatalogPage {
  games: CatalogResult[];
  /** Never more than the count limit. */
  total: number;
  hasMoreThanTotal: boolean;
  pageCount: number;
}

export const cardColumns = (sql: Queryable) => sql`
  c.game_id as id, c.name, c.slug, c.type_id as "typeId", c.cover_image_id as "coverImageId",
  c.release_label as "releaseLabel", c.release_year as "releaseYear", c.score_state as "scoreState",
  c.combined, c.critics, c.players, c.critic_votes as "criticVotes", c.player_votes as "playerVotes"`;

/**
 * What a game is sorted by when a side is asked for its highest scores. For
 * both that is the rank, where a missing side counts as average. A game that
 * the chosen side hasn't scored has nothing to be sorted by and comes last.
 */
const HIGHEST: Record<Side, (sql: Queryable) => Fragment> = {
  both: (sql) => sql`c.score_rank`,
  critics: (sql) => sql`c.critics`,
  players: (sql) => sql`c.players`,
};
/** The score that a side gave. */
const SCORE_OF: Record<Side, (sql: Queryable) => Fragment> = { ...HIGHEST, both: (sql) => sql`c.combined` };

export const bestFirst = (sql: Queryable, side: Side): Fragment => sql`${HIGHEST[side](sql)} desc nulls last, c.popularity desc, c.game_id`;
export const scoreOf = (sql: Queryable, side: Side): Fragment => SCORE_OF[side](sql);

const ORDER: Record<Exclude<Sort, "relevance">, (sql: Queryable, side: Side) => Fragment> = {
  popular: (sql) => sql`c.popularity desc, c.game_id`,
  best: bestFirst,
  newest: (sql) => sql`c.release_date desc nulls last, c.popularity desc, c.game_id`,
  name: (sql) => sql`c.sort_name, c.game_id`,
};

const EMPTY: CatalogPage = { games: [], total: 0, hasMoreThanTotal: false, pageCount: 0 };

export async function findGames(sql: Database, query: CatalogQuery, today = new Date()): Promise<CatalogPage> {
  const filter = await readFilter(sql, query, today);
  if (filter.mostGames === 0) return EMPTY;
  const offset = (query.page - 1) * PAGE_SIZE;
  const found = query.text
    ? await findByText(sql, query, filter.where, offset)
    : await browse(sql, ORDER[query.sort === "relevance" ? "popular" : query.sort](sql, query.side), filter, offset);
  const total = Math.min(found.total, COUNT_LIMIT);
  return {
    games: found.games,
    total,
    hasMoreThanTotal: found.total > COUNT_LIMIT,
    pageCount: Math.ceil(total / PAGE_SIZE),
  };
}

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

interface Found {
  games: CatalogResult[];
  total: number;
}

async function browse(
  sql: Database,
  order: Fragment,
  { where, mostGames }: Filter,
  offset: number,
): Promise<Found> {
  // Postgres would walk the whole catalog in order to find the few games of a
  // rare platform. "offset 0" makes it collect those first and then sort them.
  const matching = mostGames < FEW_GAMES ? sql`(select * from catalog c where ${where} offset 0) c` : sql`catalog c where ${where}`;
  const [games, [count]] = await Promise.all([
    sql<CatalogResult[]>`
      select ${cardColumns(sql)}, null as "matchedName"
      from ${matching} order by ${order} limit ${PAGE_SIZE} offset ${offset}`,
    sql<{ total: number }[]>`
      select count(*)::int as total from (select from catalog c where ${where} limit ${COUNT_LIMIT + 1}) counted`,
  ]);
  return { games: [...games], total: count!.total };
}

/**
 * Finds games whose name, or another name of theirs, has a word beginning with
 * each word typed, or is the same without its spaces, so "halflife" finds
 * Half-Life. When few do, misspelled words are read as known ones, so "wicther"
 * finds The Witcher. When that finds few as well, names that look like the
 * whole text are added.
 */
async function findByText(sql: Database, query: CatalogQuery, where: Fragment, offset: number): Promise<Found> {
  const text = normalizeName(query.text);
  const words = [...new Set(text.split(" "))].filter(Boolean).slice(0, MAX_WORDS);
  if (words.length === 0) return { games: [], total: 0 };
  // Being well known is worth as much as one step of match quality, at most two.
  const order =
    query.sort === "relevance"
      ? sql`c.quality + ln(1 + c.popularity) / 6 desc, c.popularity desc, c.game_id`
      : ORDER[query.sort](sql, query.side);
  return sql.begin("read only", async (tx) => {
    const run = async (hits: Fragment) => {
      const rows = await tx<(CatalogResult & { total: number; hits: number })[]>`
        with found as (${hits}), best as materialized (
          select distinct on (game_id) game_id, name, kind,
            quality - case kind when 'name' then 0 when 'alternative' then 0.2 else 0.4 end as quality
          from found order by game_id, 4 desc, kind <> 'name', name
        ), matching as materialized (
          select c.game_id, c.popularity, c.score_rank, c.critics, c.players, c.release_date, c.sort_name, b.quality,
            case when b.kind <> 'name' then b.name end as matched_name
          from best b join catalog c using (game_id)
          where ${where}
        ), places as (
          select c.game_id, c.matched_name, row_number() over (order by ${order}) as place
          from matching c order by place limit ${PAGE_SIZE} offset ${offset}
        ), page as (
          select ${cardColumns(tx)}, p.matched_name as "matchedName", p.place
          from places p join catalog c using (game_id)
        )
        select counted.*, page.*
        from (select (select count(*)::int from matching) as total, (select count(*)::int from best) as hits) counted
        left join page on true
        order by page.place`;
      return {
        // Before the filters, because few hits on one platform don't mean that the text was misspelled.
        hits: rows[0]!.hits,
        total: rows[0]!.total,
        games: rows.filter((row) => row.id !== null).map(({ total: _, hits: __, ...game }) => game),
      };
    };
    const typed = asTyped(tx, text, words);
    let found = await run(typed);
    if (found.hits >= ENOUGH) return found;
    const readings = await readingsOf(tx, words);
    const known = readings.some((list) => list.length > 1) ? sql`${typed} union all ${asRead(tx, readings)}` : typed;
    if (known !== typed) found = await run(known);
    if (found.hits >= ENOUGH) return found;
    await tx`select set_config('pg_trgm.word_similarity_threshold', ${String(LOOKS_ALIKE)}, true)`;
    return run(sql`${known} union all ${lookingAlike(tx, text)}`);
  });
}

const beginsWith = (sql: Queryable, word: string): Fragment => sql`(' ' || normalized) like ${`% ${word}%`}`;
const every = (sql: Queryable, conditions: Fragment[]): Fragment =>
  conditions.reduce((left, right) => sql`${left} and ${right}`);

/** The better the text matches as it stands, the higher the quality: from 2 to 4. */
function asTyped(sql: Queryable, text: string, words: string[]): Fragment {
  const joined = text.replaceAll(" ", "");
  const withoutSpaces = sql`
    union all
    select game_id, name, kind, case when replace(normalized, ' ', '') = ${joined} then 3.5 else 2 end
    from search_names
    where replace(normalized, ' ', '') >= ${joined} and replace(normalized, ' ', '') < ${joined + AFTER_ALL_LETTERS}`;
  return sql`
    select game_id, name, kind,
      case
        when normalized = ${text} then 4
        when normalized like ${`${text} %`} then 3
        when (' ' || normalized || ' ') like ${`% ${text} %`} then 2.5
        else 2
      end as quality
    from search_names where ${every(sql, words.map((word) => beginsWith(sql, word)))}
    ${joined.length < SHORTEST_JOINED ? sql`` : withoutSpaces}`;
}

/** Names that have a reading of every typed word. The more letters had to change, the lower the quality. */
function asRead(sql: Queryable, readings: Reading[][]): Fragment {
  const anyReading = readings.map((list) => {
    const either = list
      .map(({ word }) => beginsWith(sql, word))
      .reduce((left, right) => sql`${left} or ${right}`);
    return sql`(${either})`;
  });
  const totalCost = readings
    .map((list) => {
      // The readings are in order of their cost, so the first that fits is the cheapest.
      const cases = list
        .map(({ word, cost }) => sql`when ${beginsWith(sql, word)} then ${cost}::float8`)
        .reduce((left, right) => sql`${left} ${right}`);
      return sql`case ${cases} end`;
    })
    .reduce((left, right) => sql`${left} + ${right}`);
  return sql`
    select game_id, name, kind, 2 - 4 * (${totalCost}) / ${readings.length}::int as quality
    from search_names where ${every(sql, anyReading)}`;
}

function lookingAlike(sql: Queryable, text: string): Fragment {
  return sql`
    select game_id, name, kind,
      word_similarity(${text}, ' ' || normalized) + similarity(${text}, ' ' || normalized) - 1 as quality
    from search_names where ${text} <% (' ' || normalized)`;
}
