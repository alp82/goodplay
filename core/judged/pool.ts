import { normalizeName } from "../catalog/names.ts";
import type { Database } from "../db/client.ts";
import { understand } from "../feel/index.ts";
import { type Feel, readFeel } from "../feel/memory.ts";
import { answer, LOOKED_AT, playerAt, saidBy, tasteFor } from "./answers.ts";
import { type Question, surfaceOf } from "./lists.ts";

/** So many games of each way are put before the judges. */
const BY_LIKENESS = 9;
const BY_IGDB = 8;
const BY_GENRE = 7;

/**
 * Games that could answer a question, by ways that have little to do with each
 * other. What only today's search brings up would say nothing about the games
 * that it misses. `named` are those that somebody named before they saw any list.
 */
export async function pool(sql: Database, question: Question, named: number[]): Promise<Set<number>> {
  const { games } = await answer(sql, question);
  const feel = await readFeel(sql);
  const starts = await startsOf(sql, question);
  const anchors = starts.length > 0 ? starts : named;
  const others = await Promise.all([feel ? mostLike(sql, feel, anchors) : [], similarByIgdb(sql, anchors), bestKnown(sql, anchors)]);
  const all = new Set([...games.slice(0, LOOKED_AT + 2), ...others.flat(), ...named]);
  for (const start of starts) all.delete(start);
  return all;
}

/** The games that a question itself names. */
async function startsOf(sql: Database, { kind, ask }: Question): Promise<number[]> {
  const surface = surfaceOf(kind);
  if (surface === "feel") return (await understand(sql, ask)).like.map(({ id }) => id);
  if (surface === "similar") return (await sql<{ id: number }[]>`select id from games where slug = ${ask}`).map(({ id }) => id);
  const taste = await tasteFor(sql, ask);
  return taste ? taste.loved.map((row) => taste.feel.prints.gameIds[row]!) : [];
}

async function mostLike(sql: Database, { prints, likeness }: Feel, anchors: number[]): Promise<number[]> {
  const judged = await sql<{ id: number }[]>`
    select coalesce(f.judged_game_id, g.id) as id from games g left join fingerprint_families f on f.game_id = g.id where g.id = any(${anchors}::int[])`;
  const rows = judged.flatMap(({ id }) => prints.row.get(id) ?? []);
  const alike = rows.map((row) => likeness.withAll(row));
  const sum = (row: number) => alike.reduce((total, all) => total + all[row]!, 0);
  return rows.length === 0 ? [] : [...prints.row.values()].filter((row) => !rows.includes(row)).toSorted((a, b) => sum(b) - sum(a)).slice(0, BY_LIKENESS).map((row) => prints.gameIds[row]!);
}

/** What IGDB lists as similar to most of them. */
async function similarByIgdb(sql: Database, anchors: number[]): Promise<number[]> {
  const rows = await sql<{ id: number }[]>`
    select c.game_id as id from games g, unnest(g.similar_igdb_ids) igdb join games other on other.igdb_id = igdb join catalog c on c.game_id = other.id
    where g.id = any(${anchors}::int[]) and other.id <> all(${anchors}::int[]) and not c.erotic
    group by c.game_id, c.popularity order by count(*) desc, c.popularity desc limit ${BY_IGDB}`;
  return rows.map(({ id }) => id);
}

/** The best known games with the genre and the theme that most of them have. */
async function bestKnown(sql: Database, anchors: number[]): Promise<number[]> {
  const usual = async (column: "genre_ids" | "theme_ids") => (await sql<{ id: number }[]>`
    select term as id from catalog, unnest(${sql(column)}) term where game_id = any(${anchors}::int[]) group by term order by count(*) desc, term limit 1`)[0]?.id;
  const [genre, theme] = await Promise.all([usual("genre_ids"), usual("theme_ids")]);
  if (genre === undefined) return [];
  const rows = await sql<{ id: number }[]>`
    select game_id as id from catalog where ${genre} = any(genre_ids) ${theme === undefined ? sql`` : sql`and ${theme} = any(theme_ids)`}
      and game_id <> all(${anchors}::int[]) and not erotic
    order by popularity desc, game_id limit ${BY_GENRE}`;
  return rows.map(({ id }) => id);
}

const NAMED = /^(.+?)\s*\((\d{4})\)\s*$/;

/** From here on a game is known well enough to be the one that is meant. */
const WELL_KNOWN = 20;

/**
 * The game that somebody means by "Portal 2 (2011)", or null. The year may be
 * one off, because regions differ. Whoever played a game in early access names
 * an earlier year than the catalog has.
 */
export async function findNamed(sql: Database, text: string): Promise<{ id: number; slug: string } | null> {
  const [, name = text, year] = NAMED.exec(text.trim()) ?? [];
  const rows = await sql<{ id: number; slug: string; year: number | null; popularity: number }[]>`
    select c.game_id as id, c.slug, c.release_year as year, c.popularity from search_names s join catalog c using (game_id)
    where ' ' || s.normalized like ${` ${normalizeName(name)}`} order by s.kind = 'name' desc, c.popularity desc limit 20`;
  const isThen = (one: { year: number | null }) => year === undefined || (one.year !== null && Math.abs(one.year - Number(year)) <= 1);
  const later = rows.filter((one) => one.popularity >= WELL_KNOWN && (one.year ?? 0) > Number(year));
  return rows.find(isThen) ?? (later.length === 1 ? later[0]! : null);
}

/** What a question says to a judge, and not a word about how games are found. */
export async function describe(sql: Database, question: Question): Promise<string[]> {
  switch (surfaceOf(question.kind)) {
    case "feel": return [`Somebody typed: "${question.ask}"`];
    case "similar": {
      const [game] = await names(sql, (await sql<{ id: number }[]>`select id from games where slug = ${question.ask}`).map(({ id }) => id));
      return [`Somebody likes ${game?.text ?? question.ask} and wants similar games.`];
    }
    case "taste": {
      const player = playerAt(question.ask);
      if (!player) throw new Error(`Nobody has the key ${question.ask} in core/taste/players.ts.`);
      const said = saidBy(player);
      const ids = await sql<{ id: number; slug: string }[]>`select id, slug from games where slug = any(${[...said.keys()]}::text[])`;
      const text = new Map((await names(sql, ids.map(({ id }) => id))).map((one) => [one.id, one.text]));
      const list = (verdict: string) => ids.filter(({ slug }) => said.get(slug) === verdict).map(({ id }) => text.get(id)).join("; ");
      return [player.who, `Loved: ${list("loved")}`, `Found all right: ${list("fine")}`, `Not for them: ${list("no")}`];
    }
  }
}

/** Name, year and studio: enough to know which game is meant, and no hint at who brought it up. */
export async function names(sql: Database, ids: number[]): Promise<{ id: number; text: string }[]> {
  const rows = await sql<{ id: number; name: string; year: number | null; studio: string | null }[]>`
    select g.id, g.name, coalesce(c.release_year, extract(year from g.first_release_date)::int) as year,
      (select t.name from game_companies gc join terms t on t.kind = 'company' and t.id = gc.company_id where gc.game_id = g.id and gc.developer order by t.id limit 1) as studio
    from games g left join catalog c on c.game_id = g.id where g.id = any(${ids}::int[])`;
  return rows.map(({ id, name, year, studio }) => {
    const about = [year, studio].filter((one) => one !== null).join(", ");
    return { id, text: about ? `${name} (${about})` : name };
  });
}
