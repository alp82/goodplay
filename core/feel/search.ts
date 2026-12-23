import { cardColumns, type GameCard, readFilter } from "../catalog/search.ts";
import { PAGE_SIZE } from "../catalog/query.ts";
import type { Database } from "../db/client.ts";
import { HIGHEST_SCORE } from "../fingerprint/definition.ts";
import type { Aspect } from "./aspects.ts";
import { type FeelIdea, ideasFor } from "./ideas.ts";
import { NOTICED } from "./fingerprints.ts";
import { type Feel, readFeel } from "./memory.ts";
import type { FeelQuery } from "./query.ts";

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
  /** What was wanted and is hardly there. Often empty. */
  lacks: Aspect[];
  /** Wishes that nobody could judge for this game, most of all what should never be there. Often empty. */
  unsure: Aspect[];
}

export interface FeelPage {
  games: FeelResult[];
  /** How many games fit well enough to be listed at all. */
  total: number;
  pageCount: number;
  /** The start games in the order of the query, for showing them. Without a fingerprint, a game can't be searched by. */
  like: (GameCard & { hasFingerprint: boolean })[];
  /** The wishes as words. An address that the list doesn't have is left out. */
  more: Aspect[];
  less: Aspect[];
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

const MOST_RESULTS = 240;
const MOST_REASONS = 3;
const MOST_IDEAS = 8;
const LEAST_FIT = 30;
/** A wish is granted from this score on. */
const PLENTY = 7;

/** Finds the games that feel as wished. The best fit comes first. */
export async function findByFeel(sql: Database, query: FeelQuery): Promise<FeelPage> {
  const feel = await readFeel(sql);
  const like = await readStartGames(sql, feel, query.like);
  const empty: FeelPage = { games: [], total: 0, pageCount: 0, like: like.map(({ row: _, ...game }) => game), more: [], less: [], never: [], ideas: [], searched: feel?.prints.size ?? 0 };
  if (!feel) return empty;
  const { prints, likeness } = feel;
  const columns = (addresses: string[]) => addresses.flatMap((address) => prints.column.get(address) ?? []);
  const [more, less, never] = [columns(query.more), columns(query.less), columns(query.never)];
  const asked = [...more, ...less, ...never];
  const named = (list: number[]) => list.map((column) => prints.aspects[column]!);
  const wishes = { more: named(more), less: named(less), never: named(never) };
  const starts = like.flatMap(({ row }) => (row === null ? [] : [row]));
  if (starts.length + asked.length === 0) {
    return { ...empty, ideas: ideasFor(feel, prints.gameIds.map((_, row) => row), { starts, asked, count: MOST_IDEAS }) };
  }

  const allowed = await readAllowed(sql, feel, query);
  const own = new Set(starts);
  const found: { row: number; fit: number }[] = [];
  for (const row of allowed.keys()) {
    if (own.has(row) || never.some((column) => (prints.value(row, column) ?? 0) >= NOTICED)) continue;
    const parts: number[] = starts.map((start) => likeness.between(start, row));
    for (const column of more) {
      const value = prints.value(row, column) ?? HIGHEST_SCORE / 4;
      const base = Math.max(0, ...starts.map((start) => prints.value(start, column) ?? 0));
      parts.push(Math.min(1, value / Math.min(HIGHEST_SCORE, Math.max(PLENTY, base + 2))));
    }
    for (const column of less) {
      const value = prints.value(row, column);
      parts.push(1 - (value ?? HIGHEST_SCORE / 4) / HIGHEST_SCORE);
    }
    const fit = parts.length === 0 ? 100 : 100 * (parts.reduce((sum, part) => sum + part, 0) / parts.length);
    if (fit >= LEAST_FIT) found.push({ row, fit });
  }
  found.sort((a, b) => b.fit - a.fit || a.row - b.row);
  const total = Math.min(found.length, MOST_RESULTS);
  const shown = found.slice(0, total).slice((query.page - 1) * PAGE_SIZE, query.page * PAGE_SIZE);
  const cards = await readCards(sql, shown.map(({ row }) => allowed.get(row)!));
  return {
    ...empty, ...wishes, ideas: ideasFor(feel, found.map(({ row }) => row), { starts, asked, count: MOST_IDEAS }), total, pageCount: Math.ceil(total / PAGE_SIZE),
    games: shown.flatMap(({ row, fit }) => {
      const card = cards.get(allowed.get(row)!);
      if (!card) return [];
      const reason = (column: number, because: FeelReason["because"]): FeelReason => {
        const aspect = prints.aspects[column]!;
        return { ...aspect, because, score: aspect.kind === "score" ? prints.value(row, column) : null };
      };
      const granted = [
        ...more.filter((column) => (prints.value(row, column) ?? 0) >= PLENTY - 2).map((column) => reason(column, "more")),
        ...less.filter((column) => (prints.value(row, column) ?? HIGHEST_SCORE) <= 2).map((column) => reason(column, "less")),
      ];
      const shared = starts.flatMap((start) => likeness.shared(start, row).slice(0, MOST_REASONS))
        .filter(({ column }) => !more.includes(column) && !less.includes(column))
        .toSorted((a, b) => b.weight - a.weight)
        .map(({ column }) => reason(column, "shared"));
      const reasons = [...new Map([...granted, ...shared].map((one) => [one.address, one])).values()].slice(0, MOST_REASONS);
      const lacks = named(more.filter((column) => (prints.value(row, column) ?? HIGHEST_SCORE) < NOTICED));
      const unsure = named(asked.filter((column) => prints.value(row, column) === null));
      return [{ ...card, fit: Math.round(fit), reasons, lacks, unsure }];
    }),
  };
}

/** The rows that pass the filters, each with the game to show for it. A port can pass where the game that was judged doesn't. */
async function readAllowed(sql: Database, { prints }: Feel, query: FeelQuery): Promise<Map<number, number>> {
  const { where } = await readFilter(sql, { ...query, text: "", sort: "popular" }, new Date());
  const rows = await sql<{ judged: number; id: number }[]>`
    select distinct on (judged) judged, c.game_id as id
    from (
      select game_id, game_id as judged from fingerprints where version = ${prints.list.version}
      union all
      select f.game_id, f.judged_game_id from fingerprint_families f
      join fingerprints p on p.version = ${prints.list.version} and p.game_id = f.judged_game_id
    ) forms join catalog c using (game_id)
    where ${where}
    order by judged, c.game_id <> judged, c.popularity desc, c.game_id`;
  return new Map(rows.flatMap(({ judged, id }) => {
    const row = prints.row.get(judged);
    return row === undefined ? [] : [[row, id] as const];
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

export async function readCards(sql: Database, ids: number[]): Promise<Map<number, GameCard>> {
  if (ids.length === 0) return new Map();
  const cards = await sql<GameCard[]>`select ${cardColumns(sql)} from catalog c where c.game_id = any(${ids}::int[])`;
  return new Map(cards.map((card) => [card.id, card]));
}
