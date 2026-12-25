import { normalizeName } from "../catalog/names.ts";
import type { Database } from "../db/client.ts";
import { CATALOG_KEPT_FOR, type Feel, readFeel } from "../feel/memory.ts";
import { type Fit, type Known, learn, MOST_LOOKED_AT } from "./learn.ts";
import { type TasteSpace, spaceOf } from "./space.ts";
import { idsIn, type Leaning, playedIn, type TasteForm } from "./verdicts.ts";

/**
 * A well-made game is a little more likely to please whoever plays it. This is
 * how much one standard deviation of the score counts beside the taste. It
 * decides between games that fit the same, and little else.
 */
const QUALITY = 0.06;
/** The rank of a game without any, a little below the average. */
const NO_RANK = 65;
/** For a game whose year nobody knows, so that it is far from no other. */
const NO_YEAR = 2012;

/** What the catalog knows about the games with a fingerprint, by row. */
export interface Shelf {
  popularity: Float64Array;
  /** How far the score is above the average, in standard deviations. */
  quality: Float64Array;
  /** The year in which it first came out. */
  years: Int16Array;
  /** The series and the franchises that a game belongs to. */
  series: string[][];
  /** What a game shares with its remakes and other editions, also with those that only have the same name. */
  editions: string[][];
}

/** What somebody said, and what follows from it. It lives as long as one request. */
export interface Taste {
  feel: Feel;
  space: TasteSpace;
  shelf: Shelf;
  /** By the row of the game that was judged. A port and the game itself are one. */
  known: Known[];
  loved: number[];
  no: number[];
  /** What they have played, also without a word about how it was. It says nothing about their taste, and they don't need to hear of it. */
  played: number[];
  leanings: ReadonlyMap<number, Leaning>;
  fit: Fit;
  /** How well each game fits, and a little of how good it is. By row. */
  value: Float32Array;
  /** Games that nobody has judged yet. They count as soon as they have a fingerprint. */
  waiting: number[];
}

/** Null when there are no fingerprints at all. It stops with an error once nobody waits for it any more. */
export async function readTaste(sql: Database, form: TasteForm, signal?: AbortSignal): Promise<Taste | null> {
  const feel = await readFeel(sql);
  if (!feel) return null;
  const [shelf, rows] = await Promise.all([readShelf(sql, feel), rowsOf(sql, feel, [...idsIn(form)])]);
  const known = new Map<number, Known>();
  const waiting: number[] = [];
  for (const { id, verdict } of form.games) {
    const row = rows.get(id);
    if (row === undefined) {
      waiting.push(id);
      continue;
    }
    // Whatever was said last about a game or one of its ports counts, and the newest stands at the end.
    known.delete(row);
    known.set(row, { row, verdict });
  }
  const leanings = new Map(Object.entries(form.traits).flatMap(([address, leaning]) => {
    const column = feel.prints.column.get(address);
    return column === undefined ? [] : [[column, leaning] as const];
  }));
  await spaceOf(feel).compareAhead([...known.keys()].slice(-MOST_LOOKED_AT), signal);
  const played = [...playedIn(form)].flatMap((id) => rows.get(id) ?? []);
  return { ...tasteOf(feel, shelf, [...known.values()], leanings), played: [...new Set(played)], waiting };
}

/** The same without a database, for whoever has everything at hand. */
export function tasteOf(feel: Feel, shelf: Shelf, known: Known[], leanings: ReadonlyMap<number, Leaning> = new Map()): Taste {
  const space = spaceOf(feel);
  const fit = learn(space, shelf, known, leanings);
  const having = (verdict: Known["verdict"]) => known.filter((one) => one.verdict === verdict).map(({ row }) => row);
  return {
    feel, space, shelf, known, leanings, fit, waiting: [], loved: having("loved"), no: having("no"), played: known.filter(({ verdict }) => verdict !== "want").map(({ row }) => row),
    value: fit.value.map((one, row) => one + QUALITY * shelf.quality[row]!),
  };
}

/** The row of each game that has a fingerprint, or whose other edition has one, also when it became part of that one since. */
export async function rowsOf(sql: Database, { prints }: Feel, ids: number[]): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  const families = await sql<{ id: number; judged: number }[]>`
    select asked.id, coalesce(m.judged_game_id, f.main_game_id) as judged from unnest(${ids}::int[]) asked(id)
    left join foldings f on f.game_id = asked.id and f.kind <> 'addon'
    left join fingerprint_families m on m.game_id = coalesce(f.main_game_id, asked.id)
    where coalesce(m.judged_game_id, f.main_game_id) is not null`;
  const judged = new Map(families.map((family) => [family.id, family.judged]));
  return new Map(ids.flatMap((id) => {
    const row = prints.row.get(judged.get(id) ?? id);
    return row === undefined ? [] : [[id, row] as const];
  }));
}

const shelves = new WeakMap<Feel, { at: number; shelf: Promise<Shelf> }>();

export async function readShelf(sql: Database, feel: Feel): Promise<Shelf> {
  const last = shelves.get(feel);
  if (last && performance.now() - last.at < CATALOG_KEPT_FOR) return last.shelf;
  const shelf = findShelf(sql, feel);
  shelves.set(feel, { at: performance.now(), shelf });
  shelf.catch(() => shelves.delete(feel));
  return shelf;
}

async function findShelf(sql: Database, { prints }: Feel): Promise<Shelf> {
  const facts = await sql<{ id: number; name: string; first: number; popularity: number; rank: number | null; year: number | null; series: string[] }[]>`
    select c.game_id as id, c.name, coalesce(g.parent_igdb_id, g.igdb_id) as first, c.popularity, c.score_rank as rank, c.release_year as year,
      array(select 's' || unnest(g.series_ids) union select 'f' || unnest(g.franchise_ids)) as series
    from catalog c join games g on g.id = c.game_id where c.game_id = any(${prints.gameIds}::int[])`;
  const popularity = new Float64Array(prints.size);
  const ranks = new Float64Array(prints.size).fill(NO_RANK);
  const years = new Int16Array(prints.size).fill(NO_YEAR);
  const [series, editions]: string[][][] = [prints.gameIds.map(() => []), prints.gameIds.map(() => [])];
  for (const fact of facts) {
    const row = prints.row.get(fact.id)!;
    popularity[row] = fact.popularity;
    ranks[row] = fact.rank ?? NO_RANK;
    years[row] = fact.year ?? NO_YEAR;
    series![row] = fact.series;
    editions![row] = [`first ${fact.first}`, `name ${normalizeName(fact.name)}`];
  }
  const mean = ranks.reduce((sum, rank) => sum + rank, 0) / prints.size;
  const deviation = Math.sqrt(ranks.reduce((sum, rank) => sum + (rank - mean) ** 2, 0) / prints.size) || 1;
  return { popularity, quality: ranks.map((rank) => (rank - mean) / deviation), years, series: series!, editions: editions! };
}
