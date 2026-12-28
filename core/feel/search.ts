import { PAGE_SIZE } from "../catalog/query.ts";
import { cardColumns, type GameCard } from "../catalog/search.ts";
import { readFilter } from "../catalog/filter.ts";
import type { Database } from "../db/client.ts";
import type { Aspect } from "./aspects.ts";
import { type Fingerprints, NOTICED } from "./fingerprints.ts";
import { type FeelIdea, ideasFor } from "./ideas.ts";
import { CATALOG_KEPT_FOR, type Feel, readFeel } from "./memory.ts";
import { type Musts, mustsOf } from "./musts.ts";
import { type Outside, outsideOf } from "./outside.ts";
import type { Degree, FeelQuery } from "./query.ts";
import { tellShared } from "./shared.ts";
import { GRANTED, granted, grantsOf, weightAt, type Wish } from "./wishes.ts";

/** Why a game was found: one aspect of it, and what it has to do with the search. */
export interface FeelReason extends Aspect {
  /**
   * - shared: a start game has it too
   * - more: it was wanted, and this game has it
   * - less: less of it was wanted, and this game has little or nothing of it
   */
  because: "shared" | "more" | "less";
  /** How much of it the game has, from 0 to 10. Null for a flag or a choice. */
  score: number | null;
}

export interface FeelResult extends GameCard {
  /** From 0 to 100. */
  fit: number;
  /** Two or three, the one that made the most difference first. */
  reasons: FeelReason[];
  /** What was wanted and is hardly there, what the search is about first. Often empty. */
  lacks: Aspect[];
  /** Wishes that nobody could judge for this game, most of all what should never be there. Often empty. */
  unsure: Aspect[];
  /** Which of the filters it doesn't pass. Only where hardly anything that does fits. */
  outside: Outside[];
}

/** A wish as words, with how far to go. */
export type WishedAspect = Aspect & { degree: Degree | null };

export interface FeelPage {
  games: FeelResult[];
  /** How many games fit. Of one series only the best few count. When there are hardly any, the page also has those that come closest. */
  total: number;
  pageCount: number;
  /** The start games in the order of the query, for showing them. Without a fingerprint, a game can't be searched by. */
  like: (GameCard & { hasFingerprint: boolean })[];
  /** The wishes as words. An address that the list doesn't have is left out. */
  more: WishedAspect[];
  less: WishedAspect[];
  never: Aspect[];
  /**
   * What to ask for next, the best idea first: aspects that divide these
   * results, and with start games also what could be turned down from there.
   * With an empty search, good places to begin.
   */
  ideas: FeelIdea[];
  /** How many games could have been found: those with a fingerprint. */
  searched: number;
}

/** No search by feel names more games than these, so with as many there may be others. */
export const MOST_RESULTS = 240;
const MOST_REASONS = 3;
const MOST_IDEAS = 8;
/** Games below this don't fit. When hardly any game does, those that come closest fill the first page. */
const LEAST_FIT = 45;
const CLOSEST_FIT = 20;
/** So many pages of those are kept until it is known which of them are too many of one series. */
const SPARE = 2;
/** Results from one series, and from the series of a start game, which somebody who names it already knows. */
const PER_SERIES = 3;
const PER_OWN_SERIES = 2;
/** So many of the best are looked at to fill the results, because some are left out for their series. */
const LONGLIST = 3 * MOST_RESULTS;
/** What being like the start games counts beside a single wish, and how much more for each further one. */
const LIKENESS_SHARE = { alone: 1, perWish: 0.35 };
/** A game that is like only one of two start games fits less than one between them. */
const LEAST_ALIKE_SHARE = 0.6;
/** Below that a wish is as good as ignored. */
const IGNORED = 0.3;

/** How well each game fits somebody's own taste. */
export interface OwnFit {
  /** The fingerprints that it comes from. New ones can arrive at any moment, and the search has to go by the same ones. */
  feel: Feel;
  /** From 0 to 1 by a game's row, or null for one that they know already. */
  of(row: number): number | null;
}
/** What a taste counts beside everything that was asked for. */
const OWN_SHARE = 0.4;

/** What else the order goes by. */
export interface OrderBy {
  /** Somebody's own taste: the games that fit both come first, and none that they know already. */
  own?: OwnFit;
  /** The games of the only word that was asked for, by their number, the best example first. They come in this order, and whatever else fits comes behind them. */
  examples?: number[];
}

/**
 * Finds the games that feel as wished. The best fit comes first, and of two
 * that fit the same the better known one.
 */
export async function findByFeel(sql: Database, query: FeelQuery, { own, examples }: OrderBy = {}): Promise<FeelPage> {
  const feel = own?.feel ?? (await readFeel(sql));
  const like = await readStartGames(sql, feel, query.like);
  const empty: FeelPage = {
    games: [], total: 0, pageCount: 0, like: like.map(({ row: _, ...game }) => game), more: [], less: [], never: [], ideas: [], searched: feel?.prints.size ?? 0,
  };
  if (!feel) return empty;
  const { prints } = feel;
  const columns = (addresses: string[]) => addresses.flatMap((address) => prints.column.get(address) ?? []);
  const named = (list: number[]) => list.map((column) => prints.aspects[column]!);
  const [more, less, never] = [columns(query.more), columns(query.less), columns(query.never)];
  const degreeOf = (column: number) => query.degrees?.[prints.aspects[column]!.address] ?? null;
  const wished = (list: number[]) => list.map((column) => ({ ...prints.aspects[column]!, degree: degreeOf(column) }));
  const page = { ...empty, more: wished(more), less: wished(less), never: named(never) };
  const starts = [...new Set(like.flatMap(({ row }) => row ?? []))];
  const asked = [...more, ...less, ...never];
  const ideas = (rows: number[]) => ideasFor(feel, rows, { starts, asked, count: MOST_IDEAS });
  if (starts.length + asked.length === 0) return { ...page, ideas: ideas([...prints.row.values()]) };

  const { found, listed: best, wishes, musts } = await compare(sql, feel, query, { starts, never, more, less, own });
  const listed = examples ? examplesFirst(prints, examples, { found, best }) : best;
  const shown = listed.slice((query.page - 1) * PAGE_SIZE, query.page * PAGE_SIZE);
  const cards = await readCards(sql, shown.map(({ id }) => id));
  return {
    ...page, ideas: ideas(found.map(({ row }) => row)), total: best.filter(isFitting).length, pageCount: Math.ceil(listed.length / PAGE_SIZE),
    games: shown.flatMap(({ row, id, fit, outside }) => {
      const card = cards.get(id);
      if (!card) return [];
      const lacks = wishes
        .filter((one) => one.turn === "more" && prints.value(row, one.column) !== null && granted({ ...one, before: null }, prints.value(row, one.column)!) < IGNORED)
        .toSorted((a, b) => (musts.needs.get(b.column) ?? 0) - (musts.needs.get(a.column) ?? 0));
      return [{
        ...card, fit, outside,
        reasons: explain(feel, row, starts, wishes),
        lacks: named(lacks.map(({ column }) => column)),
        unsure: named(asked.filter((column) => prints.value(row, column) === null)),
      }];
    }),
  };
}

interface Compared {
  /** All that fit, and with hardly any those that come closest. */
  found: Found[];
  /** The best of them without too many of one series. */
  listed: Found[];
  wishes: Wish[];
  musts: Musts;
}

async function compare(sql: Database, feel: Feel, query: FeelQuery, { starts, never, more, less, own }: { starts: number[]; never: number[]; more: number[]; less: number[]; own: OwnFit | undefined }, canWarn = true): Promise<Compared> {
  const { prints } = feel;
  const degreeOf = (column: number) => query.degrees?.[prints.aspects[column]!.address] ?? null;
  const wish = (turn: Wish["turn"]) => (column: number): Wish => ({
    column, turn, weight: weightAt(degreeOf(column)),
    degree: prints.aspects[column]!.kind === "score" ? degreeOf(column) : null,
    before: beforeOf(prints, starts, column),
  });
  const wishes = [...more.map(wish("more")), ...less.map(wish("less"))];
  const musts = mustsOf(feel, { starts, wishes });
  const rankOf = (allowed: Allowed) => rank(feel, { allowed, starts, wishes, never, musts, canWarn });
  const within = rankOf(await readAllowed(sql, feel, query));
  const others = await withOthers(sql, feel, query, within.filter(isFitting).length);
  const fitting = others ? rankOf(others) : within;
  const found = own ? forSomebody(fitting, own) : fitting;
  const listed = (await limitSeries(sql, found, query.like)).filter((one, place) => isFitting(one) || place < PAGE_SIZE);
  return { found, listed, wishes, musts };
}

/** Of one series there may be more than usual, because whoever put the examples in order has seen to that. */
function examplesFirst({ row: rowOf }: Fingerprints, examples: number[], { found, best }: { found: Found[]; best: Found[] }): Found[] {
  const byRow = new Map(found.map((one) => [one.row, one]));
  const first = new Set(examples.flatMap((id) => byRow.get(rowOf.get(id) ?? -1) ?? []));
  return [...first, ...best.filter((one) => !first.has(one))].slice(0, MOST_RESULTS);
}

/** All games that a search by feel finds, the best first, and nothing about them. With `own` only those that suit somebody. */
export async function allByFeel(sql: Database, query: FeelQuery, { own }: Pick<OrderBy, "own"> = {}): Promise<number[]> {
  const feel = await readFeel(sql);
  if (!feel) return [];
  const starts = (await readStartGames(sql, feel, query.like)).flatMap(({ row }) => row ?? []);
  const [more, less, never] = [query.more, query.less, query.never].map((addresses) => addresses.flatMap((address) => feel.prints.column.get(address) ?? [])) as [number[], number[], number[]];
  if (starts.length + more.length + less.length + never.length === 0) return [];
  const { listed } = await compare(sql, feel, query, { starts: [...new Set(starts)], never, more, less, own }, false);
  return listed.filter(isFitting).map(({ id }) => id);
}

interface Found {
  row: number;
  /** The game to show. */
  id: number;
  fit: number;
  outside: Outside[];
}

const isFitting = ({ fit }: Found) => fit >= LEAST_FIT;

interface Asked {
  allowed: Allowed;
  starts: number[];
  wishes: Wish[];
  never: number[];
  canWarn: boolean;
  musts: Musts;
}

/** The games that pass, by fit. */
function rank(feel: Feel, { allowed, starts, wishes, never, musts, canWarn }: Asked): Found[] {
  const { prints, likeness } = feel;
  const alike = starts.map((start) => likeness.withAll(start));
  const share = starts.length === 0 ? 0 : LIKENESS_SHARE.alone + LIKENESS_SHARE.perWish * Math.max(0, wishes.length - 1);
  const grants = wishes.map((wish) => grantsOf(feel, wish));
  const parts = share + wishes.reduce((total, { weight }) => total + weight, 0);
  const found: (Found & { popularity: number })[] = [];
  for (const [row, { id, popularity, outside = [], keeps = 1 }] of allowed) {
    if (starts.includes(row) || never.some((column) => (prints.value(row, column) ?? (canWarn ? 0 : NOTICED)) >= NOTICED)) continue;
    let sum = grants.reduce((total, grant, index) => total + wishes[index]!.weight * grant(row), 0);
    if (alike.length > 0) {
      const points = alike.map((all) => likeness.points(all[row]!) / 100);
      const mean = points.reduce((total, one) => total + one, 0) / points.length;
      sum += share * (LEAST_ALIKE_SHARE * Math.min(...points) + (1 - LEAST_ALIKE_SHARE) * mean);
    }
    const close = parts === 0 ? 100 : (100 * sum) / parts;
    if (close >= CLOSEST_FIT) found.push({ row, id, fit: Math.round(close * musts.keeps(row) * keeps), popularity, outside });
  }
  return found
    .toSorted((a, b) => b.fit - a.fit || b.popularity - a.popularity || a.id - b.id)
    .filter((one, place) => isFitting(one) || place < SPARE * PAGE_SIZE);
}

/** The same games in the order that suits somebody. What was asked for still counts more than what they usually like. */
function forSomebody(found: Found[], own: OwnFit): Found[] {
  return found
    .flatMap((one) => {
      const fits = own.of(one.row);
      return fits === null ? [] : [{ one, both: (1 - OWN_SHARE) * one.fit + OWN_SHARE * 100 * fits }];
    })
    .toSorted((a, b) => b.both - a.both)
    .map(({ one }) => one);
}

/** How much of it the start games have. Of several, the one with the most counts. */
function beforeOf(prints: Fingerprints, starts: number[], column: number): number | null {
  const scores = starts.flatMap((start) => prints.value(start, column) ?? []);
  return scores.length > 0 ? Math.max(...scores) : null;
}

/**
 * What made the difference: the wishes that this game grants better than the
 * average game, and what it shares with the start games more than others do.
 * With start games at least one reason is about them.
 */
function explain(feel: Feel, row: number, starts: number[], wishes: Wish[]): FeelReason[] {
  const { prints, common } = feel;
  const grants = wishes
    .flatMap((wish) => {
      const score = prints.value(row, wish.column);
      if (score === null || granted(wish, score) < GRANTED) return [];
      return [{ column: wish.column, because: wish.turn, weight: wish.weight * (granted(wish, score) - granted(wish, common.average[wish.column]!)) }];
    })
    .toSorted((a, b) => b.weight - a.weight)
    .slice(0, starts.length > 0 ? MOST_REASONS - 1 : MOST_REASONS);
  const telling = starts.length === 0 ? [] : tellShared(feel, starts, row, {
    count: MOST_REASONS - grants.length, said: grants.map(({ column }) => column), without: wishes.map(({ column }) => column),
  });
  return [...grants, ...telling.map((column) => ({ column, because: "shared" as const }))].map(({ column, because }) => {
    const aspect = prints.aspects[column]!;
    return { ...aspect, because, score: aspect.kind === "score" ? prints.value(row, column) : null };
  });
}

/** Keeps a big series from filling the page with itself. */
async function limitSeries(sql: Database, found: Found[], startIds: number[]): Promise<Found[]> {
  const best = found.slice(0, LONGLIST);
  if (best.length === 0) return [];
  const rows = await sql<{ id: number; series: string[] }[]>`
    select g.id, array(select 's' || unnest(g.series_ids) union all select 'f' || unnest(g.franchise_ids)) as series
    from games g where g.id = any(${[...startIds, ...best.map(({ id }) => id)]}::int[])`;
  const seriesOf = new Map(rows.map(({ id, series }) => [id, series]));
  const own = new Set(startIds.flatMap((id) => seriesOf.get(id) ?? []));
  const counts = new Map<string, number>();
  const listed: Found[] = [];
  for (const one of best) {
    if (listed.length === MOST_RESULTS) break;
    const series = seriesOf.get(one.id) ?? [];
    if (series.some((name) => (counts.get(name) ?? 0) >= (own.has(name) ? PER_OWN_SERIES : PER_SERIES))) continue;
    for (const name of series) counts.set(name, (counts.get(name) ?? 0) + 1);
    listed.push(one);
  }
  return listed;
}

/** By row, the game to show for it. */
type Allowed = Map<number, { id: number; popularity: number; year: number | null; outside?: Outside[]; keeps?: number }>;

/**
 * With hardly any that fit, also the games from other years, and with none at
 * all those for other platforms. Whoever finds two football games from the 80s
 * wants more football rather than more of the 80s, but owns only one console.
 */
async function withOthers(sql: Database, feel: Feel, query: FeelQuery, fitting: number): Promise<Allowed | null> {
  const isTimed = query.from !== null || query.to !== null;
  const isForAll = query.platform === null || fitting > 0;
  if (fitting >= PAGE_SIZE || (isForAll && !isTimed)) return null;
  const open = { ...query, ...(isTimed && ANY_YEAR) };
  const [here, all] = await Promise.all([readAllowed(sql, feel, open), readAllowed(sql, feel, isForAll ? open : { ...open, platform: null })]);
  return new Map([...all].map(([row, game]) => [row, { ...(here.get(row) ?? game), ...outsideOf(query, game.year, here.has(row)) }]));
}

/** The last few filters, as long as there are no new fingerprints. */
const lastAllowed = new WeakMap<Fingerprints, Map<string, { at: number; rows: Promise<Allowed> }>>();
const KEPT_FILTERS = 20;
const ANY_YEAR = { from: 0, to: 9999 };

type AllowedQuery = FeelQuery & { morePlatforms?: string[] };

export async function readAllowed(sql: Database, { prints }: Feel, query: AllowedQuery): Promise<Allowed> {
  const { like: _, more: __, less: ___, never: ____, degrees: _____, page: ______, ...filter } = query;
  const key = JSON.stringify(filter);
  let filters = lastAllowed.get(prints);
  if (!filters) lastAllowed.set(prints, (filters = new Map()));
  const last = filters.get(key);
  if (last && performance.now() - last.at < CATALOG_KEPT_FOR) return last.rows;
  const rows = findAllowed(sql, prints, query);
  filters.delete(key);
  filters.set(key, { at: performance.now(), rows });
  if (filters.size > KEPT_FILTERS) filters.delete(filters.keys().next().value!);
  rows.catch(() => filters.delete(key));
  return rows;
}

/**
 * The games that pass the catalog's filters. A port can pass for its platform
 * where the game that was judged for it doesn't. It is as old as the first of
 * them, so an old game on a new console isn't one from the last few years.
 */
async function findAllowed(sql: Database, prints: Fingerprints, query: AllowedQuery): Promise<Allowed> {
  const isTimed = query.from !== null || query.to !== null;
  const [from, to] = [query.from ?? ANY_YEAR.from, query.to ?? ANY_YEAR.to];
  const { where, mostGames } = await readFilter(sql, { ...query, from: null, to: null, text: "", sort: "popular", words: null, feel: null }, new Date());
  if (mostGames === 0) return new Map();
  const { version } = prints.list;
  const catalog = isTimed ? sql`(select judged, c.*, min(c.release_year) over (partition by judged) as made from forms join catalog c using (game_id))` : sql`(forms join catalog using (game_id))`;
  const rows = await sql<{ judged: number; id: number; popularity: number; year: number | null }[]>`
    with forms as (
      select game_id, game_id as judged from fingerprints where version = ${version}
      union all
      select f.game_id, f.judged_game_id from fingerprint_families f
      join fingerprints p on p.version = ${version} and p.game_id = f.judged_game_id
    )
    select distinct on (judged) judged, c.game_id as id, c.popularity, ${isTimed ? sql`made` : sql`c.release_year`} as year
    from ${catalog} c
    where ${where} ${isTimed ? sql`and made between ${from}::int and ${to}::int` : sql``}
    order by judged, coalesce(c.release_year between ${from}::int and ${to}::int, false) desc, c.game_id <> judged, c.popularity desc, c.game_id`;
  return new Map(rows.flatMap(({ judged, ...game }) => {
    const row = prints.row.get(judged);
    return row === undefined ? [] : [[row, game] as const];
  }));
}

async function readStartGames(sql: Database, feel: Feel | null, ids: number[]): Promise<(GameCard & { hasFingerprint: boolean; row: number | null })[]> {
  if (ids.length === 0) return [];
  const [cards, families] = await Promise.all([
    readCards(sql, ids),
    sql<{ id: number; judged: number }[]>`
      select game_id as id, judged_game_id as judged from fingerprint_families where game_id = any(${ids}::int[])`,
  ]);
  const judged = new Map(families.map((family) => [family.id, family.judged]));
  return ids.flatMap((id) => {
    const card = cards.get(id);
    const row = feel?.prints.row.get(judged.get(id) ?? id) ?? null;
    return card ? [{ ...card, hasFingerprint: row !== null, row }] : [];
  });
}

/** The cards of these games. One that became part of another since somebody saved it has that one's card, under its old id. */
export async function readCards(sql: Database, ids: number[]): Promise<Map<number, GameCard>> {
  if (ids.length === 0) return new Map();
  const cards = await sql<(GameCard & { asked: number })[]>`
    select ${cardColumns(sql)}, asked.id as asked from unnest(${ids}::int[]) asked(id)
    left join foldings f on f.game_id = asked.id and f.kind <> 'addon'
    join catalog c on c.game_id = coalesce(f.main_game_id, asked.id)`;
  return new Map(cards.map(({ asked, ...card }) => [asked, { ...card, id: asked }]));
}
