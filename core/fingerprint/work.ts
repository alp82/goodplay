import { isProgramFile, normalizeName } from "../catalog/names.ts";
import type { Database, Fragment, Queryable } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import { saysNothingAboutPlay } from "../similarity/noise.ts";
import { readList, takeTurn } from "./lists.ts";

/** How long a writer may keep games before others can get them. Every command of the writer starts the time again. */
export const KEEP_MINUTES = 60;
const NAMES_SHOWN = 6;
const FORMS_SHOWN = 4;
const KEYWORDS_SHOWN = 60;
const WRITER = /^[a-z0-9][a-z0-9._-]{0,39}$/;

/** What the catalog knows about a game, for somebody who has to judge it. */
export interface GameFacts {
  id: number;
  name: string;
  year: number | null;
  type: string | null;
  otherNames: string[];
  otherForms: string[];
  developers: string[];
  publishers: string[];
  platforms: string[];
  genres: string[];
  themes: string[];
  modes: string[];
  perspectives: string[];
  keywords: string[];
  summary: string | null;
}

export interface Work {
  version: string;
  games: GameFacts[];
  dueAt: Date;
  /** Set when there is nothing for this writer: when the next game in other hands comes free, or null when nothing is left. */
  next: { inOtherHands: number; freeAt: Date } | null;
}

export interface Places {
  from: number;
  /** Null for all the rest. */
  to: number | null;
}

export function checkWriter(writer: string | undefined): string {
  if (writer && WRITER.test(writer)) return writer;
  throw new Error("Say who you are with --writer=<name>: lower case letters, digits, dots and dashes, at most 40. Keep the same name all the time.");
}

/** How many answers a game needs: as many as planned, and a third one when two clash. */
export const wanted = (sql: Queryable): Fragment => sql`greatest(q.answers_wanted, case when f.disputed then 3 else 0 end)`;

/**
 * Gives a writer the next games, the best known first. Games the writer still
 * has in hand come first, so asking again after a crash gives the same ones
 * back. Nobody gets a game twice, and nobody learns that others judge it too.
 */
export async function takeGames(
  sql: Database,
  options: {
    writer: string; count: number; version?: string; keepMinutes?: number; now?: Date;
    /** Only games from these places in the queue. The best known game is at 1. */
    places?: Places;
    /** Games that this writer leaves for later. */
    leave?: number[];
  },
): Promise<Work> {
  const { writer, count, places, leave = [] } = options;
  const now = options.now ?? new Date();
  const dueAt = new Date(now.getTime() + (options.keepMinutes ?? KEEP_MINUTES) * 60_000);
  return takeTurn(sql, async (tx) => {
    const { version } = await readList(tx, options.version);
    const games = await tx<{ id: number }[]>`
      with answers as (
        select game_id, count(*) as given, bool_or(writer = ${writer}) as mine
        from fingerprint_answers where version = ${version} group by game_id
      ), hands as (
        select h.game_id, count(*) filter (where h.writer <> ${writer}) as others, bool_or(h.writer = ${writer}) as mine
        from (${inHand(tx, version, now)}) h group by h.game_id
      )
      select q.game_id as id from fingerprint_queue q
      left join answers a using (game_id)
      left join hands h using (game_id)
      left join fingerprints f on f.version = q.version and f.game_id = q.game_id
      where q.version = ${version} and a.mine is not true
        and coalesce(a.given, 0) + coalesce(h.others, 0) < ${wanted(tx)}
        and q.game_id <> all(${leave}::int[])
        ${places ? tx`and q.position >= ${places.from} ${places.to === null ? tx`` : tx`and q.position <= ${places.to}`}` : tx``}
      order by h.mine is true desc, q.position
      limit ${count}`;
    const ids = games.map((game) => game.id);
    await tx`
      insert into fingerprint_handouts (version, writer, game_id, given_at, due_at)
      select ${version}, ${writer}, id, ${now}, ${dueAt} from unnest(${ids}::int[]) id
      on conflict (version, writer, game_id) do update set
        given_at = case when fingerprint_handouts.due_at > ${now} then fingerprint_handouts.given_at else excluded.given_at end,
        due_at = excluded.due_at`;
    let next: Work["next"] = null;
    if (ids.length === 0) {
      const [others] = await tx<{ games: number; free: Date | null }[]>`
        select count(distinct game_id)::int as games, min(due_at) as free from (${inHand(tx, version, now)}) h where writer <> ${writer}`;
      if (others?.free) next = { inOtherHands: others.games, freeAt: others.free };
    }
    return { version, dueAt, next, games: await readFacts(tx, ids) };
  });
}

/** Lets others have a game at once that a writer won't judge now. */
export async function giveBack(sql: Database, options: { writer: string; version: string; game: number; now?: Date }): Promise<void> {
  const { writer, version, game, now = new Date() } = options;
  await sql`
    update fingerprint_handouts set due_at = ${now}
    where version = ${version} and writer = ${writer} and game_id = ${game} and due_at > ${now}`;
}

/** What writers are working on: given out, not answered, and not kept too long. */
export const inHand = (sql: Queryable, version: string, now: Date): Fragment => sql`
  select h.* from fingerprint_handouts h
  where h.version = ${version} and h.due_at > ${now} and not exists (
    select from fingerprint_answers a
    where a.version = h.version and a.game_id = h.game_id and a.writer = h.writer)`;

interface FactRow extends Omit<GameFacts, "developers" | "publishers"> {
  companies: { name: string; developer: boolean; publisher: boolean }[];
}

async function readFacts(sql: Queryable, ids: number[]): Promise<GameFacts[]> {
  const terms = (kind: string, column: Fragment) => sql`
    array(select t.name from unnest(${column}) with ordinality u(id, place)
      join terms t on t.kind = ${kind} and t.id = u.id order by u.place)`;
  const rows = await sql<FactRow[]>`
    select g.id, g.name, c.release_year as year, nullif(type.name, 'Main Game') as type, g.summary,
      ${terms("platform", sql`g.platform_ids`)} as platforms, ${terms("genre", sql`g.genre_ids`)} as genres,
      ${terms("theme", sql`g.theme_ids`)} as themes, ${terms("mode", sql`g.mode_ids`)} as modes,
      ${terms("perspective", sql`g.perspective_ids`)} as perspectives, ${terms("keyword", sql`g.keyword_ids`)} as keywords,
      array(select a.name from alternative_names a where a.game_id = g.id and ${isProgramFile(sql)} is not true
        order by a.name !~ '[a-zA-Z]', a.name) as "otherNames",
      array(select o.name || coalesce(' (' || o.release_year || ')', '') from fingerprint_families m
        join catalog o on o.game_id = m.game_id
        where m.judged_game_id = g.id and o.type_id <> ${GAME_TYPE.bundle} order by o.popularity desc, o.game_id limit ${FORMS_SHOWN}) as "otherForms",
      (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'developer', gc.developer, 'publisher', gc.publisher) order by t.name), '[]')
        from game_companies gc join terms t on t.kind = 'company' and t.id = gc.company_id where gc.game_id = g.id) as companies
    from unnest(${ids}::int[]) with ordinality wanted(id, place)
    join games g on g.id = wanted.id
    left join catalog c on c.game_id = g.id
    left join terms type on type.kind = 'game-type' and type.id = g.type_id
    order by wanted.place`;
  return rows.map(({ companies, ...game }) => ({
    ...game,
    otherNames: distinctNames(game.name, game.otherNames),
    keywords: game.keywords.filter((keyword) => !saysNothingAboutPlay(keyword)).slice(0, KEYWORDS_SHOWN),
    developers: companies.filter((company) => company.developer).map((company) => company.name),
    publishers: companies.filter((company) => company.publisher).map((company) => company.name),
  }));
}

/** Leaves out names that only differ in spelling. */
function distinctNames(name: string, others: string[]): string[] {
  const seen = new Set([normalizeName(name)]);
  return others.filter((other) => {
    const normalized = normalizeName(other);
    if (!normalized || seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  }).slice(0, NAMES_SHOWN);
}

/** The games as compact text. Lines without anything to say are left out. */
export function describeGames(games: GameFacts[]): string {
  return games.map((game) => {
    const line = (label: string, values: string[]) => (values.length > 0 ? [`${label}: ${values.join(", ")}`] : []);
    return [
      `## game ${game.id}: ${game.name}${game.year ? ` (${game.year})` : ""}${game.type ? `, ${game.type.toLowerCase()}` : ""}`,
      ...line("Also called", game.otherNames),
      ...line("Same game as", game.otherForms),
      ...line("Developer", game.developers),
      ...line("Publisher", game.publishers),
      ...line("Platforms", game.platforms),
      ...line("Genres", game.genres),
      ...line("Themes", game.themes),
      ...line("Modes", game.modes),
      ...line("View", game.perspectives),
      ...line("Keywords", game.keywords),
      ...line("Summary", game.summary ? [game.summary.replace(/\s+/g, " ").trim()] : []),
    ].join("\n");
  }).join("\n\n");
}
