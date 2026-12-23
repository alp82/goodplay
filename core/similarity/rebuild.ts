import type { Database, Queryable } from "../db/client.ts";
import { GAME_STATUS, GAME_TYPE } from "../igdb/terms.ts";
import { normalizeName } from "../catalog/names.ts";
import { lastDayOf } from "../catalog/releases.ts";
import { type SimilarityGame, SimilarityIndex, type Trait } from "./similar.ts";
import { saysNothingAboutPlay } from "./noise.ts";
import { isScenery, type Meaning, meaningOf, type TermKind, type Worth } from "./vocabulary.ts";

const BATCH = 5000;

/** How telling a shared trait is, before its rarity. */
const WEIGHT: Record<Worth | "detail" | "series" | "franchise" | "developer", number> = {
  play: 1.3,
  subject: 0.8,
  style: 0.5,
  general: 0.6,
  detail: 0.6,
  series: 1,
  franchise: 0.8,
  developer: 0.7,
};

/** From this many keywords on, some of them only note what can be seen somewhere in the game. */
const MANY_KEYWORDS = 15;

/** Links between two forms of one game. Two remasters of the same original are versions of each other too. */
export const SAME_GAME = {
  links: ["remake", "remaster", "port", "expanded-game"],
  types: [GAME_TYPE.remake, GAME_TYPE.remaster, GAME_TYPE.port, GAME_TYPE.expandedGame],
};
/** Links that only hold between the two: a bundle has several games, and mods of one game differ from each other. */
export const SAME_BASE = { links: ["bundle", "fork"], types: [GAME_TYPE.fork, GAME_TYPE.mod] };

/** Loads the listed games with everything their similarity is judged by. */
export async function loadSimilarityGames(sql: Queryable, today = new Date()): Promise<SimilarityGame[]> {
  const traitsOf = await loadTraits(sql);
  const versions = await loadVersions(sql);
  const listed = new Map<number, number>();
  const rows: GameRow[] = [];
  let after = 0;
  for (;;) {
    const batch = await sql<GameRow[]>`
      select c.game_id as id, c.name, g.igdb_id, g.status_id, g.series_ids, g.franchise_ids, g.keyword_ids, g.theme_ids,
        g.genre_ids, g.mode_ids, g.perspective_ids, g.platform_ids, g.similar_igdb_ids,
        c.release_year as year, c.popularity, c.erotic,
        -- IGDB gives a status to games that can be played early, and nobody rates one that can't be played.
        g.status_id is null and c.critic_votes + c.player_votes = 0 and case
          when c.release_date is null then exists (select from releases where game_id = c.game_id and precision = 'unknown')
          else ${lastDayOf(sql, sql`c.release_date`, sql`c.release_precision`)} > ${today}::date
        end as upcoming,
        array(select company_id from game_companies where game_id = c.game_id and developer) as developer_ids
      from catalog c join games g on g.id = c.game_id
      where c.game_id > ${after} order by c.game_id limit ${BATCH}`;
    if (batch.length === 0) break;
    after = batch.at(-1)!.id;
    for (const row of batch) {
      listed.set(row.igdb_id, row.id);
      rows.push(row);
    }
  }
  const namesakes = groupNamesakes(rows);
  return rows.map((row) => ({
    id: row.id,
    traits: [
      ...row.series_ids.map((id) => makerTrait("series", id)),
      ...row.franchise_ids.map((id) => makerTrait("franchise", id)),
      ...row.developer_ids.map((id) => makerTrait("developer", id)),
      ...traitsOf({
        genre: row.genre_ids,
        theme: row.theme_ids,
        mode: row.mode_ids,
        perspective: row.perspective_ids,
        keyword: row.keyword_ids,
      }),
    ],
    neighbours: row.similar_igdb_ids.flatMap((igdbId) => listed.get(igdbId) ?? []),
    versions: [...(versions.get(row.id) ?? []), ...namesakesOf(row).flatMap((key) => namesakes.get(key) ?? [])].filter(
      (id) => id !== row.id,
    ),
    platforms: row.platform_ids,
    year: row.year,
    popularity: row.popularity,
    erotic: row.erotic,
    suggestable: !row.upcoming && row.status_id !== GAME_STATUS.cancelled && row.status_id !== GAME_STATUS.rumored,
  }));
}

interface GameRow {
  id: number;
  name: string;
  igdb_id: number;
  status_id: number | null;
  series_ids: number[];
  franchise_ids: number[];
  keyword_ids: number[];
  theme_ids: number[];
  genre_ids: number[];
  mode_ids: number[];
  perspective_ids: number[];
  platform_ids: number[];
  similar_igdb_ids: number[];
  developer_ids: number[];
  year: number | null;
  popularity: number;
  erotic: boolean;
  upcoming: boolean;
}

/**
 * A game of the same name by the same developer is the game itself on another
 * console, whether IGDB links the two or not.
 */
function groupNamesakes(rows: GameRow[]): Map<string, number[]> {
  const groups = new Map<string, number[]>();
  for (const row of rows) {
    for (const key of namesakesOf(row)) {
      const group = groups.get(key);
      if (group) group.push(row.id);
      else groups.set(key, [row.id]);
    }
  }
  return groups;
}

function namesakesOf(row: GameRow): string[] {
  const name = normalizeName(row.name);
  return row.developer_ids.map((developer) => `${developer} ${name}`);
}

const makerTrait = (kind: "series" | "franchise" | "developer", id: number): Trait => ({
  kind, id, weight: WEIGHT[kind], named: true, covers: [],
});

/** In this order the terms for one meaning are asked for the id that stands for all of them. */
const TERM_KINDS = ["genre", "theme", "mode", "perspective", "keyword"] as const satisfies TermKind[];

/**
 * Turns a game's terms into the traits they mean. Every spelling of a trait
 * gives the same one, and what a trait already says is added. A keyword
 * without a meaning is a detail, or nothing at all.
 */
async function loadTraits(sql: Queryable): Promise<(terms: Record<TermKind, number[]>) => Set<Trait>> {
  const rows = await sql<{ kind: TermKind; id: number; name: string }[]>`
    select kind, id, name from terms where kind = any(${TERM_KINDS}::text[])
    order by array_position(${TERM_KINDS}::text[], kind), id`;
  const byMeaning = new Map<Meaning, Trait>();
  const meant = new Map<string, Trait>();
  const details = new Map<number, Trait>();
  const scenery = new Set<number>();
  for (const { kind, id, name } of rows) {
    const meaning = meaningOf(kind, name);
    if (kind === "keyword" && !saysNothingAboutPlay(name)) {
      details.set(id, { kind: "detail", id, weight: WEIGHT.detail, named: false, covers: [] });
      if (isScenery(name)) scenery.add(id);
    }
    if (!meaning) continue;
    let trait = byMeaning.get(meaning);
    if (!trait) {
      trait = { kind, id, weight: WEIGHT[meaning.worth], named: meaning.worth !== "general", covers: [] };
      byMeaning.set(meaning, trait);
    }
    meant.set(`${kind}:${id}`, trait);
  }
  for (const [meaning, trait] of byMeaning) trait.covers = meaning.covers.flatMap((covered) => byMeaning.get(covered) ?? []);
  return (terms) => {
    const hasMany = terms.keyword.length >= MANY_KEYWORDS;
    const own = TERM_KINDS.flatMap((kind) =>
      terms[kind].flatMap((id) => {
        const trait = hasMany && kind === "keyword" && scenery.has(id) ? undefined : meant.get(`${kind}:${id}`);
        return trait ?? (kind === "keyword" ? details.get(id) : undefined) ?? [];
      }),
    );
    return new Set(own.flatMap((trait) => [trait, ...trait.covers]));
  };
}

/** Per listed game the other listed versions of it, whichever of the two names the other. */
async function loadVersions(sql: Queryable): Promise<Map<number, number[]>> {
  const versions = new Map<number, Set<number>>();
  const add = (game: number, other: number) => {
    if (game === other) return;
    const known = versions.get(game);
    if (known) known.add(other);
    else versions.set(game, new Set([other]));
  };
  for (const group of connected(await loadPairs(sql, SAME_GAME))) {
    for (const game of group) for (const other of group) add(game, other);
  }
  for (const { a, b } of await loadPairs(sql, SAME_BASE)) {
    add(a, b);
    add(b, a);
  }
  return new Map([...versions].map(([game, others]) => [game, [...others]]));
}

interface Pair {
  a: number;
  b: number;
}

/** Linked games, with an edition or add-on replaced by its main game. */
async function loadPairs(sql: Queryable, { links, types }: { links: string[]; types: number[] }): Promise<Pair[]> {
  return sql<Pair[]>`
    with pairs as (
      select l.game_id as a, g.id as b
      from game_links l join games g on g.igdb_id = l.target_igdb_id
      where l.kind = any(${links}::text[])
      union
      select g.id, p.id
      from games g join games p on p.igdb_id = g.parent_igdb_id
      where g.type_id = any(${types}::int[])
    )
    select distinct coalesce(fa.main_game_id, p.a) as a, coalesce(fb.main_game_id, p.b) as b
    from pairs p
    left join foldings fa on fa.game_id = p.a
    left join foldings fb on fb.game_id = p.b`;
}

/** Groups of games that a chain of pairs connects. */
function connected(pairs: Pair[]): number[][] {
  const groups = new Map<number, number[]>();
  for (const { a, b } of pairs) {
    const [one, two] = [groups.get(a) ?? [a], groups.get(b) ?? [b]];
    if (one === two) continue;
    const joined = [...one, ...two];
    for (const game of joined) groups.set(game, joined);
  }
  return [...new Set(groups.values())];
}

/** Finds the similar games of every listed game. Only lists that changed are written. */
export async function rebuildSimilarGames(
  sql: Database,
  at: Date,
  log: (message: string) => void = () => {},
  signal?: AbortSignal,
): Promise<void> {
  const games = await loadSimilarityGames(sql, at);
  const index = new SimilarityIndex(games);
  await sql`delete from similar_games s where not exists (select from catalog c where c.game_id = s.game_id)`;
  let lastReport = performance.now();
  for (let start = 0; start < games.length; start += BATCH) {
    signal?.throwIfAborted();
    const rows = games
      .slice(start, start + BATCH)
      .map((game) => ({ game_id: game.id, items: index.similarTo(game.id) }));
    await sql`
      insert into similar_games (game_id, items, calculated_at)
      select game_id, items, ${at}::timestamptz
      from jsonb_to_recordset(${sql.json(rows as never)}) as r(game_id int, items jsonb)
      on conflict (game_id) do update set items = excluded.items, calculated_at = excluded.calculated_at
      where similar_games.items is distinct from excluded.items`;
    if (performance.now() - lastReport > 5000) {
      lastReport = performance.now();
      log(`similar games: ${start + rows.length} of ${games.length}`);
    }
  }
}
