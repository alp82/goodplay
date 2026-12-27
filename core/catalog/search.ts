export { catalogHint, type Turn, turnsFor } from "./computer.ts";
import { sureIds } from "../matching/counts.ts";
import type { Computer } from "../computer/index.ts";
import { computerFirst, groupByComputer, pageByGroup, type Groups } from "./computer.ts";
import type { Database, Fragment, Queryable } from "../db/client.ts";
import type { ScoreState } from "../scoring/score.ts";
import { normalizeName } from "./names.ts";
import { readCatalogQuery, type CatalogQuery, catalogPath, COUNT_LIMIT, PAGE_SIZE, type Side, type Sort } from "./query.ts";
import { type Beside, every, type Filter, HIGHEST, readFilters } from "./filter.ts";
import { knownWords } from "./known-words.ts";
import { type Reading, readingsOf } from "./spelling.ts";

/** With at least this many games found, and one of them by the whole text, no further interpretation of it is tried. */
const ENOUGH = 10;
/** The least quality of a name that has every typed word in it. */
const HAS_WORDS = 2;
/** The least quality of a name that has the whole text in it. */
const HAS_TEXT = 2.3;
/** The least quality of a name that begins with the text. */
const BEGINS = 3;
/** The least quality of a name that is the text, however it is written. */
const IS_TEXT = 3.3;
/** Nobody misspelled a text that stands in the name of a game that so many people know. */
const KNOWN = 50;
/** Another name that is so few letters away from the game's own is a slip that somebody wrote down, like "Shadow of the Collosus". */
const A_SLIP = 3;
/** How far the other parts of a series come behind the part that somebody asked for. That takes even an exact name below `HAS_WORDS`, because it lacks the number. */
const OTHER_PART = 2.01;
/** How much a name must look like the whole text to be found by that alone. 1 is the same, 0 has nothing in common. */
const LOOKS_ALIKE = 0.5;
const MAX_WORDS = 8;
/** Shorter text without its spaces is the beginning of too many names. */
const SHORTEST_JOINED = 4;
/** Sorts after every name that begins with the same letters. */
const AFTER_ALL_LETTERS = "\u{10FFFF}";
/** A filter that leaves fewer games than this is applied before sorting. */
const FEW_GAMES = 10_000;
/** Only words as short as this can be in too many names to put them all in order. */
const SHORT = 3;
/** What "the" or "s" finds is looked for in so many games only, the first in the order that was asked for. */
const NEAREST = 20_000;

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
  /** The text stands only inside that other name, and other games have it in their own. So this one comes behind them. */
  comesBehind: boolean;
}

export interface CatalogPage {
  games: CatalogResult[];
  /** Never more than the count limit. */
  total: number;
  /** There are more, but nobody counted them. */
  hasMoreThanTotal: boolean;
  /** How many games there really are, however many. Only known of the whole list, from the last rebuild. */
  listed: number | null;
  pageCount: number;
  /** All that were found and have a place on the planet, the best match first. Only where somebody asked for them. */
  placed: number[];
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
export const bestFirst = (sql: Queryable, side: Side): Fragment => sql`${HIGHEST[side](sql)} desc nulls last, c.popularity desc, c.game_id`;

const ORDER: Record<Exclude<Sort, "relevance">, (sql: Queryable, side: Side) => Fragment> = {
  popular: (sql) => sql`c.popularity desc, c.game_id`,
  best: bestFirst,
  newest: (sql) => sql`c.release_date desc nulls last, c.popularity desc, c.game_id`,
  name: (sql) => sql`c.sort_name, c.game_id`,
};

/** An exact numbered title also takes precedence over continuations of its number. */
const orderedMatches = (sql: Queryable) => sql`ordered as (
  select m.*, case
    when longer_number then last_exact
    when inside_other and not own and last_own is not null then greatest(last_own, otherwise)
  end as behind
  from matching m, (
    select min(closeness) filter (where own) as last_own, min(closeness) filter (where exact) as last_exact from matching
  ) o
)`;

const closestFirst = (sql: Queryable) => sql`least(c.closeness, c.behind) desc, c.behind is not null, c.closeness desc, c.popularity desc, c.game_id`;

const EMPTY: CatalogPage = { games: [], total: 0, hasMoreThanTotal: false, listed: null, pageCount: 0, placed: [] };

/** What the pages show of these games, in no order. */
export async function cardsOf(sql: Queryable, gameIds: number[]): Promise<GameCard[]> {
  if (gameIds.length === 0) return [];
  return [...(await sql<GameCard[]>`select ${cardColumns(sql)} from catalog c where c.game_id = any(${gameIds}::int[])`)];
}

/** Games that a text means without being in their names, and how well each fits: the quality of a name that would fit as well. */
export interface Meant {
  ids: number[];
  qualities: number[];
  /** Every word was understood, so none is misspelled. */
  isSure: boolean;
}

export interface FindOptions extends Beside {
  computer?: Computer | null;
  withPlaces?: boolean;
  /** They are found beside those that have the text in their names. */
  meant?: Meant | null;
}

export async function findGames(sql: Database, query: CatalogQuery, today = new Date(), { withPlaces = false, meant = null, computer, forPc = !!computer, ...others }: FindOptions = {}): Promise<CatalogPage> {
  const beside = { ...others, forPc };
  const filter = await readFilters(sql, query.text ? { ...query, erotic: true } : query, beside, today);
  if (filter.mostGames === 0) return EMPTY;
  const groups = computer ? await groupByComputer(sql, computer) : undefined;
  const offset = (query.page - 1) * PAGE_SIZE;
  const found = query.text
    ? await findByText(sql, query, filter, { offset, withPlaces, meant, groups })
    : await browse(sql, ORDER[query.sort === "relevance" ? "popular" : query.sort](sql, query.side), filter, { offset, withPlaces, groups, isWhole: !forPc && !beside.within && beside.scored === undefined && isWholeList(query) });
  const total = Math.min(found.total, COUNT_LIMIT);
  return {
    games: found.games,
    total,
    hasMoreThanTotal: found.total > COUNT_LIMIT || found.uncounted === true,
    listed: found.listed ?? null,
    pageCount: Math.ceil(total / PAGE_SIZE),
    placed: found.placed,
  };
}

/** Whether the list leaves out nothing but erotic games, as `catalog_counts` does. The newest games leave out those that aren't out yet. */
const isWholeList = (query: CatalogQuery): boolean => query.sort !== "newest" && catalogPath({ ...query, sort: "popular", side: "both", page: 1 }) === "/games";

/** One name that was found. */
interface Hit {
  game_id: number;
  name: string;
  kind: string;
  quality: number;
  whole: boolean;
}

interface Found {
  games: CatalogResult[];
  total: number;
  /** Not every game was looked at, so there can be more than the total. */
  uncounted?: boolean;
  listed?: number | null;
  placed: number[];
}

/** Which part of the list is wanted, and whether all of it that is on the planet. */
interface Part { groups?: Groups; offset: number; withPlaces: boolean }

/**
 * The games that a filter leaves. Postgres would walk the whole catalog in order
 * to find the few of a rare platform. "offset 0" makes it collect those first
 * and then sort them.
 */
const filtered = (sql: Queryable, { where, mostGames }: Filter, few = FEW_GAMES): Fragment =>
  mostGames < few ? sql`(select * from catalog c where ${where} offset 0) c` : sql`catalog c where ${where}`;

async function browse(
  sql: Database,
  order: Fragment,
  filter: Filter,
  { offset, withPlaces, groups, isWhole }: Part & { isWhole: boolean },
): Promise<Found> {
  const take = (part: Filter, limit: number, skip: number) => sql<CatalogResult[]>`
    select ${cardColumns(sql)}, null as "matchedName", false as "comesBehind"
    from ${filtered(sql, part)} order by ${order} limit ${limit} offset ${skip}`;
  const [games, count, placed] = await Promise.all([
    groups ? pageByGroup(sql, filter, groups, offset, take) : take(filter, PAGE_SIZE, offset),
    countBrowsed(sql, filter, isWhole),
    withPlaces ? sql<{ id: number }[]>`select c.game_id as id from planet_places join catalog c using (game_id) where ${filter.where} order by ${computerFirst(sql, groups, order)}` : [],
  ]);
  return { games: [...games], ...count, placed: placed.map(({ id }) => id) };
}

/** The last rebuild counted the whole list. Anything else is counted here, up to the limit. */
async function countBrowsed(sql: Database, { where }: Filter, isWhole: boolean): Promise<Pick<Found, "total" | "listed">> {
  if (isWhole) {
    const [counted] = await sql<{ games: number }[]>`select games from catalog_counts where games > 0`;
    if (counted) return { total: counted.games, listed: counted.games };
  }
  const [count] = await sql<{ total: number }[]>`
    select count(*)::int as total from (select from catalog c where ${where} limit ${COUNT_LIMIT + 1}) counted`;
  return { total: count!.total };
}

/**
 * Finds games whose name, or another name of theirs, has a word beginning with
 * each word typed, or is the same without its spaces, so "halflife" finds
 * Half-Life. When few do, and none of them is a known game with the whole text
 * in its name, misspelled words are read as known ones, so "wicther" finds
 * The Witcher. When that finds few as well, even common words are doubted,
 * so "hollow night" finds Hollow Knight, and names that look like the whole text
 * are added. An erotic game that nobody asked for comes up only by its whole name.
 */
async function findByText(sql: Database, query: CatalogQuery, filter: Filter, { offset, withPlaces, meant, groups }: Part & { meant: Meant | null }): Promise<Found> {
  const text = normalizeName(query.text);
  const words = wordsOf(text);
  if (words.length === 0) return { games: [], total: 0, placed: [] };
  const order = computerFirst(sql, groups, query.sort === "relevance" ? closestFirst(sql) : ORDER[query.sort](sql, query.side));
  const known = await knownWords(sql);
  return sql.begin("read only", async (tx) => {
    const common = words.every((word) => word.length <= SHORT) && (await areCommon(tx, words));
    const nearest = common
      ? tx`nearest as materialized (
          select c.game_id from ${filtered(tx, filter, 5 * NEAREST)}
          order by ${ORDER[query.sort === "relevance" ? "popular" : query.sort](tx, query.side)} limit ${NEAREST}
        ), `
      : tx``;
    const run = async (hits: Fragment) => {
      const rows = await tx<(CatalogResult & { total: number; hits: number; closest: number | null; is_known: boolean; uncounted: boolean; all: Hit[] | null; placed: number[] | null })[]>`
        with ${nearest} ${bestNames(tx, hits)}, matching as materialized (
          select c.game_id, c.popularity, c.score_rank, c.critics, c.players, c.release_date, c.sort_name, b.own, b.inside_other,
            b.kind = 'name' and b.quality = 4 as exact,
            ${/\d$/.test(text) ? tx`b.kind = 'name' and c.sort_name ~ ${`^${text.replace(/^(the|a|an) /, "")}[0-9]`}` : tx`false`} as longer_number,
            -- Many games also go by the name of their series. That makes none of them "Call of Duty" itself.
            case when b.kind not in ('name', ${MEANT}) and c.sort_name like ${`${text} %`} then least(b.quality, 3) else b.quality end + known.steps as closeness,
            b.otherwise + known.steps as otherwise, case when b.kind <> 'name' then b.name end as matched_name
          from best b join catalog c using (game_id),
            -- Being known to a hundred people is worth one step of match quality, to thousands two.
            lateral (select ln(1 + c.popularity) / 4 as steps) known
          where ${filter.where} ${query.erotic ? tx`` : tx`and (not c.erotic or b.quality >= ${IS_TEXT})`}
        ), ${orderedMatches(tx)}, places as (
          select c.game_id, c.matched_name, c.behind is not null as comes_behind, row_number() over (order by ${order}) as place
          from ordered c order by place limit ${PAGE_SIZE} offset ${offset}
        ), page as (
          select ${cardColumns(tx)}, p.matched_name as "matchedName", p.comes_behind as "comesBehind", p.place
          from places p join catalog c using (game_id)
        )
        select counted.*, page.*
        from (
          select (select count(*)::int from matching) as total, (select count(*)::int from best) as hits, (select max(quality)::float8 from best where kind <> ${MEANT}) as closest,
            ${standsInKnownName(tx, text)} as is_known,
            ${common ? tx`(select count(*) = ${NEAREST} from nearest)` : tx`false`} as uncounted,
            case when (select count(*) from best) < ${ENOUGH} then (select jsonb_agg(jsonb_build_object('game_id', game_id, 'name', name, 'kind', kind, 'quality', raw, 'whole', whole)) from found) end as "all",
            ${withPlaces ? tx`(select array_agg(c.game_id order by ${order}) from ordered c join planet_places p on p.game_id = c.game_id)` : tx`null::int[]`} as placed
        ) counted
        left join page on true
        order by page.place`;
      const { all, placed, hits: found, closest, is_known: isKnown, total, uncounted } = rows[0]!;
      return {
        hits: found,
        // Before the filters, because few hits on one platform don't mean that the text was misspelled.
        many: found >= ENOUGH,
        named: (closest ?? 0) >= HAS_TEXT,
        isKnown, total, uncounted, placed: placed ?? [],
        hitsSoFar: all ? onceMore(tx, all) : hits,
        games: rows.filter((row) => row.id !== null).map(({ total: _, hits: __, closest: ___, is_known: ____, uncounted: _____, all: ______, placed: _______, ...game }) => game),
      };
    };
    let typed = asTyped(tx, text, words);
    if (common) typed = tx`select * from (${typed}) typed where whole or game_id in (select game_id from nearest)`;
    if (meant) typed = tx`${typed} union all select game_id, null, ${MEANT}, quality, false from unnest(${meant.ids}::int[], ${meant.qualities}::float8[]) as meant(game_id, quality)`;
    if (common || meant?.isSure) return run(typed);
    const dated = /^(.+) ((?:19|20)\d\d)$/.exec(text);
    if (dated) typed = sql`${typed} union all ${ofYear(tx, dated[1]!, Number(dated[2]))}`;
    let found = await run(typed);
    // A misspelled "portal2" is two words, or its number would be read as a slip.
    const apart = text.replace(/(\p{L}{3,})(\d+)/gu, "$1 $2");
    if (found.isKnown) return PART.test(apart) ? run(tx`${found.hitsSoFar} union all ${otherParts(tx, apart.replace(PART, ""))}`) : found;
    let readings: Reading[][] = [];
    const doubt = async (which: "rare" | "all") => {
      const before = readings;
      readings = readingsOf(known, wordsOf(apart), which, before);
      if (!readings.some((list, index) => list.length > (before[index]?.length ?? 1))) return;
      found = await run(tx`${found.hitsSoFar} union all ${asRead(tx, apart, readings)}`);
    };
    const asIs = found.hits;
    if (!found.many) await doubt("rare");
    // A name that has all the words, with only the rare ones misspelled, is what was meant.
    if (!found.named && found.hits === asIs) await doubt("all");
    if (found.many) return found;
    await tx`select set_config('pg_trgm.word_similarity_threshold', ${String(LOOKS_ALIKE)}, true)`;
    return run(tx`${found.hitsSoFar} union all ${lookingAlike(tx, text)}`);
  });
}

/** Which of these a game or a series is called exactly. Hardly any part of a sentence is, and this is told a hundred times faster than what else it could be. */
export async function namesOfSome(sql: Database, normalized: string[]): Promise<Set<string>> {
  const { series } = await knownWords(sql);
  const names = await sql<{ name: string }[]>`
    select distinct normalized as name from search_names
    where replace(normalized, ' ', '') = any(${normalized.map((name) => name.replaceAll(" ", ""))}) and normalized = any(${normalized})`;
  return new Set([...normalized.filter((name) => series.has(name)), ...names.map(({ name }) => name)]);
}

const wordsOf = (text: string): string[] => [...new Set(text.split(" "))].filter(Boolean).slice(0, MAX_WORDS);

/** Whether more names have the words than anybody would page through. */
async function areCommon(sql: Queryable, words: string[]): Promise<boolean> {
  const [names] = await sql<[{ many: boolean }]>`
    select count(*) > ${COUNT_LIMIT} as many
    from (select from search_names where ${every(sql, words.map((word) => beginsWith(sql, word)))} limit ${COUNT_LIMIT + 1}) counted`;
  return names.many;
}

const beginsWith = (sql: Queryable, word: string): Fragment => sql`(' ' || normalized) like ${`% ${word}%`}`;
/** What stands where a kind of name does for a game that is only meant. */
const MEANT = "meant";

/** The games that have these words in their names, as the search has them before it doubts any word. */
export const namedWith = (sql: Queryable, text: string): Fragment => asTyped(sql, text, wordsOf(text));

/** How well known the best known game is that has a text in its name, and that is called just so. Null where there is none. */
export async function knownBy(sql: Queryable, normalized: string): Promise<{ inside: number | null; whole: number | null }> {
  const [known] = await sql<[{ inside: number | null; whole: number | null }]>`
    select max(popularity)::float8 as inside, (max(popularity) filter (where normalized = ${normalized}))::float8 as whole
    from search_names join catalog using (game_id) where ${beginsWith(sql, normalized)} and (' ' || normalized || ' ') like ${`% ${normalized} %`} and kind = 'name'`;
  return known;
}

/** The better the text matches as it stands, the higher the quality: from 2 to 4. */
function asTyped(sql: Queryable, text: string, words: string[]): Fragment {
  const joined = text.replaceAll(" ", "");
  const withoutSpaces = sql`
    union all
    select game_id, name, kind, case when replace(normalized, ' ', '') = ${joined} then 3.5 else 2 end, replace(normalized, ' ', '') = ${joined}
    from search_names
    where replace(normalized, ' ', '') >= ${joined} and replace(normalized, ' ', '') < ${joined + AFTER_ALL_LETTERS}`;
  return sql`
    select game_id, name, kind,
      case
        when normalized = ${text} then 4
        when normalized like ${`${text} %`} then 3
        when (' ' || normalized || ' ') like ${`% ${text} %`} then 2.75
        when normalized like ${`${text}%`} then 2.5
        else 2
      end as quality, normalized = ${text} as whole
    from search_names where ${every(sql, words.map((word) => beginsWith(sql, word)))}
      -- "E.T." is no game whose words begin with an E and a T.
      ${words.length > 1 && words.every((word) => word.length === 1) ? sql`and (' ' || normalized || ' ') like ${`% ${text} %`}` : sql``}
    ${joined.length < SHORTEST_JOINED ? sql`` : withoutSpaces}`;
}

/** "Prey 2006" is the Prey of that year, a little ahead of the others. */
function ofYear(sql: Queryable, text: string, year: number): Fragment {
  return sql`
    select game_id, dated.name, dated.kind, quality + 0.25, whole
    from (${asTyped(sql, text, text.split(" ").slice(0, MAX_WORDS))}) dated join catalog using (game_id)
    where release_year = ${year}`;
}

/** When there are few hits, the next try takes them along and doesn't look for them again. */
const onceMore = (sql: Queryable, hits: Hit[]): Fragment =>
  sql`select * from jsonb_to_recordset(${sql.json(hits as never)}) as r(game_id int, name text, kind text, quality float8, whole boolean)`;

/** The `best` name of each game among the hits, and whether its own name or only the inside of another one has the typed words. */
const bestNames = (sql: Queryable, hits: Fragment): Fragment => sql`
  found as (
    select game_id, name, kind, whole, quality as raw,
      -- Another name says less about a game than its own, and a part of one says little.
      quality - case kind when 'name' then 0 when ${MEANT} then 0 when 'alternative' then 0.2 else 0.4 end * case when whole then 1 else 4 end as quality,
      kind = 'name' and quality >= ${HAS_WORDS} and (not whole or quality >= ${IS_TEXT}) as own,
      kind not in ('name', ${MEANT}) and quality >= ${HAS_WORDS} and quality < ${BEGINS} and not whole as inside_other
    from (${hits}) hits
  ), best as materialized (
    select distinct on (game_id) game_id, name, kind, quality, inside_other,
      bool_or(own) over game as own, max(quality) filter (where not inside_other) over game as otherwise
    from found window game as (partition by game_id) order by game_id, quality desc, kind <> 'name', name
  )`;

/** Whether a known game among the `best` has the text in its name. Only few hits are ever doubted, and of many it would take long. */
const standsInKnownName = (sql: Queryable, text: string): Fragment => sql`
  (select count(*) < ${ENOUGH} from best) and exists (
    select from best b join catalog c using (game_id)
    where b.quality >= ${HAS_TEXT} and c.popularity >= ${KNOWN} and (b.kind = 'name' or not exists (
      select from search_names own where own.game_id = b.game_id and own.kind = 'name'
        and levenshtein_less_equal(left(own.normalized, 200), left(${text}, 200), ${A_SLIP}) <= ${A_SLIP})))`;

/** Which part of a series a name says at its end. */
const PART = / (?:\d\d?|[ivx]+)$/;
/** Who asks for "Witcher 3" may like to see the others as well, behind it. */
const otherParts = (sql: Queryable, series: string): Fragment =>
  sql`select game_id, name, kind, quality - ${OTHER_PART}, false from (${asTyped(sql, series, wordsOf(series))}) parts`;

/** Names that have a reading of every typed word. The more letters had to change, the lower the quality. A name with no other words is what was meant. */
function asRead(sql: Queryable, text: string, readings: Reading[][]): Fragment {
  const wordsIn = (name: string) => name.split(" ").length;
  const lengths = [wordsIn(text), wordsIn(text.replace(/^the /, ""))];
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
    select game_id, name, kind, 2 - 4 * (${totalCost}) / ${readings.length}::int + case when no_more then 1 else 0 end as quality, no_more as whole
    from search_names, lateral (
      select array[words, words - (normalized like 'the %')::int] && ${lengths}::int[] as no_more
      from array_length(string_to_array(normalized, ' '), 1) words) length where ${every(sql, anyReading)}`;
}

function lookingAlike(sql: Queryable, text: string): Fragment {
  return sql`
    select game_id, name, kind,
      word_similarity(${text}, ' ' || normalized) + similarity(${text}, ' ' || normalized) - 1 as quality, false as whole
    from search_names where ${text} <% (' ' || normalized)`;
}

/** Only names, dates and platforms go to apps, never ranks or scores. */
export async function appGames(sql: Queryable, ids: number[]) {
  return sql<{ id: number; slug: string; name: string; year: number | null; platforms: string[] }[]>`
    select c.game_id as id,c.slug,c.name,c.release_year as year,
      array(select name from terms where kind='platform' and id=any(c.platform_ids) order by name) as platforms
    from catalog c where c.game_id=any(${ids}::int[])`;
}

export async function fromExport(sql: Database, query: { name?: string; steam?: number; igdb?: number }) {
  if (query.steam || query.igdb) {
    const rows = await sql<{ id: number }[]>`
      select distinct coalesce(f.main_game_id,g.id) as id from games g
      left join foldings f on f.game_id=g.id and f.kind='port'
      where ${query.steam ? sql`g.id in (select game_id from ${sureIds(sql, "steam")} e where external_id=${String(query.steam)})` : sql`g.igdb_id=${query.igdb ?? 0}`}`;
    return rows.map(({ id }) => id);
  }
  const byName = readCatalogQuery(new URLSearchParams({ q: query.name ?? "" }));
  if (!byName.text) return [];
  return (await findGames(sql, byName)).games.map(({ id }) => id);
}
