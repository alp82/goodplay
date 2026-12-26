import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import { normalizeName } from "../catalog/names.ts";
import { rebuildSearchNames } from "../catalog/rebuild.ts";
import type { Database } from "../db/client.ts";
import { findAmong } from "../feel/index.ts";
import type { TraitValue } from "../fingerprint/answer.ts";
import { checkDefinition, type TraitList } from "../fingerprint/definition.ts";
import { answer, playerAt, saidBy } from "./answers.ts";
import { type Judgement, type Question, surfaceOf } from "./lists.ts";
import { readSayings } from "./sayings.ts";

/**
 * A small part of the real catalog in one file: the games that were judged,
 * with what finding them needs. So a test can measure without the catalog.
 * It has facts and what follows from them, and no pictures, texts, votes or
 * scores of a source.
 */
interface Extract {
  /** The list of traits, as writers got it. */
  definition: unknown;
  games: ExtractGame[];
  /** Games that are another form of each other, by their numbers at IGDB. */
  links: { game: number; target: number; kind: string }[];
  /** Series that a question can mean by their name. */
  series: { kind: string; id: number; name: string }[];
  /** The platforms that a question names. */
  platforms: { id: number; slug: string; name: string }[];
  /** In how many names of games the words of the questions are, which tells them from slips of the finger. */
  words: Record<string, number>;
  /** By trait, or by trait and choice, one letter for each game that has a fingerprint, in their order. */
  columns: Record<string, string>;
}

interface ExtractGame {
  igdb: number;
  slug: string;
  name: string;
  /** Other names by which a question means it. */
  also?: string[];
  type: number;
  status?: number;
  year: number | null;
  /** The better known a game is, the higher. Only the order says something. */
  known: number;
  /** How many players rated it, as a step: every four of them double it. It says which game somebody means by a name. */
  heard: number;
  /** Where it stands by score, from 0 to 100 in steps of 5. */
  rank: number | null;
  erotic?: true;
  parent?: number;
  series: number[];
  franchises: number[];
  /** Its number at IGDB when another game's fingerprint speaks for it. */
  judged?: number;
  hasPrint: boolean;
  /** What IGDB's terms suggest, for games whose similar ones are judged. */
  similar?: number[];
  /** Which of the platforms above it can be played on, in any of its forms. */
  on?: number[];
  plays: string[];
}

const FILE = new URL("lists/extract.json.br", import.meta.url);
const STEPS_PER_DOUBLE = 4;
const votesAt = (heard: number) => Math.round(2 ** (heard / STEPS_PER_DOUBLE) - 1);
/** A score of 0 to 10 in halves as a letter, and one for what nobody could judge. */
const NOBODY_KNOWS = "?";
const FIRST_LETTER = 65;
const letter = (value: number) => (value === 0 ? "." : String.fromCharCode(FIRST_LETTER + 2 * value));
const valueOf = (from: string) => (from === "." ? 0 : (from.charCodeAt(0) - FIRST_LETTER) / 2);

export async function writeExtract(sql: Database, questions: Question[], judgements: Judgement[]): Promise<{ games: number; bytes: number }> {
  const wanted = await gamesFor(sql, questions, judgements);
  const platforms = await sql<Extract["platforms"]>`select id, slug, name from terms where kind = 'platform' and slug = any(${wanted.platforms}::text[]) order by id`;
  const forms = sql`
    select coalesce(m.judged_game_id, o.id) as id, array_agg(distinct platform order by platform) as on
    from games o left join fingerprint_families m on m.game_id = o.id, unnest(o.platform_ids) platform where platform = any(${platforms.map(({ id }) => id)}::int[]) group by 1`;
  const rows = await sql<(Omit<ExtractGame, "similar" | "also" | "status" | "on"> & { status: number | null; id: number; also: string[]; on: number[] | null; similar: number[] | null; traits: Record<string, TraitValue> | null; unknown: string[] | null })[]>`
    select g.id, g.igdb_id as igdb, g.slug, g.name, g.type_id as type, g.status_id as status, c.release_year as year, c.erotic, (5 * round(c.score_rank / 5))::int as rank,
      g.parent_igdb_id as parent, g.series_ids as series, g.franchise_ids as franchises, j.igdb_id as judged, f.traits, f.unknown,
      (row_number() over (order by c.popularity, c.game_id desc))::int as known, f.traits is not null as "hasPrint",
      round(${STEPS_PER_DOUBLE} * log(2, 1 + c.player_votes))::int as heard,
      array(select n.name from search_names n where n.game_id = g.id and n.kind <> 'name' and exists (
        select from unnest(${wanted.sentences}::text[]) said where ' ' || said || ' ' like '% ' || n.normalized || ' %')) as also,
      p.on, c.plays,
      (select array_agg(o.igdb_id order by place) from similar_games s, jsonb_array_elements(s.items) with ordinality i(item, place) join games o on o.id = (item ->> 'id')::int where s.game_id = g.id and g.slug = any(${wanted.similar}::text[])) as similar
    from games g join catalog c on c.game_id = g.id
    left join fingerprint_families m on m.game_id = g.id left join games j on j.id = m.judged_game_id left join (${forms}) p on p.id = g.id
    left join fingerprints f on f.game_id = g.id and f.version = (select version from fingerprint_lists order by started_at desc, version limit 1)
    where g.id = any(${wanted.ids}::int[])
    order by g.igdb_id`;
  const [{ definition }] = await sql<[{ definition: unknown }]>`select definition from fingerprint_lists order by started_at desc, version limit 1`;
  const links = await sql<Extract["links"]>`
    select g.igdb_id as game, l.target_igdb_id as target, l.kind from game_links l join games g on g.id = l.game_id join games o on o.igdb_id = l.target_igdb_id
    where g.id = any(${wanted.ids}::int[]) and o.id = any(${wanted.ids}::int[]) order by 1, 2, 3`;
  const said = wanted.sentences.flatMap((sentence) => sentence.split(" "));
  const terms = await sql<Extract["series"]>`
    select distinct t.kind, t.id, t.name from terms t join games g on (t.kind = 'series' and t.id = any(g.series_ids)) or (t.kind = 'franchise' and t.id = any(g.franchise_ids))
    where g.id = any(${wanted.ids}::int[]) order by 1, 2`;
  const words = await sql<{ word: string; names: number }[]>`select word, names from search_words where word = any(${said}::text[]) order by word`;
  const printed = rows.filter(({ traits }) => traits !== null);
  const extract: Extract = {
    definition, links: [...links], platforms: [...platforms],
    series: terms.filter(({ name }) => wordsOf(name).some((word) => said.includes(word))),
    words: Object.fromEntries(words.map(({ word, names }) => [word, names])),
    games: rows.map(({ id: _, traits: __, unknown: ___, also, on, status, similar, erotic, parent, judged, ...game }) => ({
      ...game, ...(also.length > 0 && { also }), ...(on && { on }), ...(status && { status }), ...(similar && { similar }), ...(erotic && { erotic }), ...(parent && { parent }), ...(judged && { judged }),
    })),
    columns: columnsOf(listOf(definition), printed.map(({ traits, unknown }) => ({ traits: traits ?? {}, unknown: new Set(unknown) }))),
  };
  const packed = brotliCompressSync(JSON.stringify(extract), { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 } });
  writeFileSync(FILE, packed);
  return { games: printed.length, bytes: packed.length };
}

function listOf(definition: unknown): TraitList {
  const { list, problems } = checkDefinition(definition);
  if (!list) throw new Error(`The list of traits can't be read: ${problems.join(" ")}`);
  return list;
}

/** Without "the" and "of", which are in half of all names. */
const wordsOf = (name: string): string[] => normalizeName(name).split(" ").filter((word) => word.length > 3);

/** Every game that a question names, was judged for or brings up today. */
async function gamesFor(sql: Database, questions: Question[], judgements: Judgement[]): Promise<{ ids: number[]; sentences: string[]; similar: string[]; platforms: string[] }> {
  const slugs = new Set(judgements.map(({ slug }) => slug));
  const ids = new Set<number>();
  const similar = questions.filter(({ kind }) => surfaceOf(kind) === "similar").map(({ ask }) => ask);
  for (const slug of similar) slugs.add(slug);
  for (const question of questions) {
    const { games, like } = await answer(sql, question);
    for (const id of [...games, ...like]) ids.add(id);
    if (surfaceOf(question.kind) === "taste") for (const slug of saidBy(playerAt(question.ask)).keys()) slugs.add(slug);
  }
  const rows = await sql<{ id: number }[]>`
    with named as (select id from games where slug = any(${[...slugs]}::text[]) or id = any(${[...ids]}::int[])),
      suggested as (select (item ->> 'id')::int as id from similar_games s join games g on g.id = s.game_id, jsonb_array_elements(s.items) item where g.slug = any(${similar}::text[]))
    select id from named union select id from suggested
    union select judged_game_id from fingerprint_families where game_id in (select id from named union select id from suggested)`;
  const said = [...questions.filter(({ kind }) => surfaceOf(kind) === "feel"), ...readSayings()].map(({ ask }) => ask);
  return { ids: rows.map(({ id }) => id), sentences: said.map(normalizeName), similar, platforms: said.flatMap((ask) => findAmong(ask).platform ?? []) };
}

function columnsOf(list: TraitList, prints: { traits: Record<string, TraitValue>; unknown: Set<string> }[]): Extract["columns"] {
  const columns: Extract["columns"] = {};
  const put = (address: string, letters: string[]) => {
    if (letters.some((one) => one !== ".")) columns[address] = letters.join("");
  };
  for (const { address, kind, choices } of list.traits.values()) {
    if (kind !== "choices") {
      put(address, prints.map(({ traits, unknown }) => (unknown.has(address) ? NOBODY_KNOWS : letter(Number(traits[address] ?? 0)))));
      continue;
    }
    for (const { key } of choices) {
      const own = `${address}.${key}`;
      put(own, prints.map(({ traits, unknown }) => ((traits[address] as string[] | undefined)?.includes(key) ? letter(1) : unknown.has(address) || unknown.has(own) ? NOBODY_KNOWS : ".")));
    }
  }
  return columns;
}

/** Puts the extract into an empty database. Everything in it is as in the real catalog, or stands for it in the same order. */
export async function loadExtract(sql: Database): Promise<number> {
  const { definition, games, links, series, platforms, words, columns } = JSON.parse(brotliDecompressSync(readFileSync(FILE)).toString()) as Extract;
  const list = listOf(definition);
  const { version } = list;
  const ids = new Map(games.map(({ igdb }, index) => [igdb, index + 1]));
  const rows = games.map((game, index) => ({ ...game, id: index + 1, judged: game.judged === undefined ? null : ids.get(game.judged), votes: votesAt(game.heard) }));
  await sql.begin(async (tx) => {
    await tx`insert into catalog_origin (origin) values ('igdb')`;
    await tx`create temp table given on commit drop as select * from jsonb_to_recordset(${tx.json(rows as never)}) as r(
      id int, igdb int, slug text, name text, also jsonb, type smallint, status smallint, year int, known int, votes int, rank real, erotic boolean, parent int, series jsonb, franchises jsonb, judged int, "similar" jsonb, "on" jsonb, plays text[])`;
    await tx`
      insert into games (id, igdb_id, name, slug, type_id, status_id, parent_igdb_id, series_ids, franchise_ids, imported_at) overriding system value
      select id, igdb, name, slug, type, status, parent, array(select jsonb_array_elements_text(series)::int), array(select jsonb_array_elements_text(franchises)::int), now() from given`;
    await tx`
      insert into catalog (game_id, name, sort_name, slug, type_id, release_precision, release_year, genre_ids, theme_ids, platform_ids, erotic, popularity, score_state, score_rank, critic_votes, player_votes, plays)
      select id, name, lower(name), slug, type, 'year', year, '{}', '{}', array(select jsonb_array_elements_text(coalesce("on", '[]'))::int), coalesce(erotic, false), known, 'none', rank, 0, votes, plays from given`;
    await tx`
      insert into game_links (game_id, target_igdb_id, kind)
      select g.id, target, kind from jsonb_to_recordset(${tx.json(links)}) as l(game int, target int, kind text) join given g on g.igdb = l.game`;
    await tx`insert into alternative_names (game_id, name) select id, jsonb_array_elements_text(also) from given where also is not null`;
    await tx`
      insert into similar_games (game_id, items, calculated_at)
      select id, (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'reasons', '[]'::jsonb) order by place), '[]') from jsonb_array_elements_text("similar") with ordinality s(igdb, place) join given o on o.igdb = s.igdb::int), now()
      from given where "similar" is not null`;
    await tx`insert into fingerprint_lists (version, definition, started_at) values (${version}, ${tx.json(definition as never)}, now())`;
    await tx`insert into fingerprint_families (game_id, judged_game_id) select id, judged from given where judged is not null`;
    const prints = printsFrom(list, columns, rows.filter(({ hasPrint }) => hasPrint).map(({ id }) => id));
    for (let start = 0; start < prints.length; start += BATCH) {
      await tx`
        insert into fingerprints (version, game_id, state, disputed, answers, traits, unknown, calculated_at)
        select ${version}, id, 'settled', false, 1, traits, array(select jsonb_array_elements_text(unknown)), now()
        from jsonb_to_recordset(${tx.json(prints.slice(start, start + BATCH) as never)}) as r(id int, traits jsonb, unknown jsonb)`;
    }
    await tx`insert into terms (kind, id, name) select kind, id, name from jsonb_to_recordset(${tx.json(series)}) as r(kind text, id int, name text)`;
    await tx`
      insert into terms (kind, id, slug, name, game_count)
      select 'platform', id, slug, name, (select count(*) from catalog where platform_ids @> array[p.id]) from jsonb_to_recordset(${tx.json(platforms)}) as p(id int, slug text, name text)`;
    await rebuildSearchNames(tx);
    await tx`
      insert into search_words (word, names, popularity) select key, value::int, 0 from jsonb_each_text(${tx.json(words)})
      on conflict (word) do update set names = excluded.names`;
  });
  await sql`analyze`;
  return games.length;
}

const BATCH = 1000;

/** The database that holds this very extract. Another extract gets another one. */
export const extractDatabase = (): string => `goodplay_extract_${createHash("sha256").update(readFileSync(FILE)).digest("hex").slice(0, 12)}`;

function printsFrom(list: TraitList, columns: Extract["columns"], ids: number[]): { id: number; traits: Record<string, TraitValue>; unknown: string[] }[] {
  const prints = ids.map((id) => ({ id, traits: {} as Record<string, TraitValue>, unknown: [] as string[] }));
  for (const { address, kind, choices } of list.traits.values()) {
    const parts = kind === "choices" ? choices.map(({ key }) => ({ own: `${address}.${key}`, key })) : [{ own: address, key: null }];
    for (const { own, key } of parts) {
      const letters = columns[own];
      if (letters === undefined) continue;
      for (const [index, print] of prints.entries()) {
        const one = letters[index]!;
        if (one === ".") continue;
        if (one === NOBODY_KNOWS) print.unknown.push(own);
        else if (key === null) print.traits[address] = kind === "flag" ? true : valueOf(one);
        else ((print.traits[address] ??= []) as string[]).push(key);
      }
    }
  }
  return prints;
}
