import type { Computer } from "../computer/index.ts";
import { type CatalogQuery, changed, COUNT_LIMIT } from "../catalog/query.ts";
import { type CatalogPage, findGames, type Meant, namedWith } from "../catalog/search.ts";
import { type Beside, readFilters, type Within } from "../catalog/filter.ts";
import type { Database } from "../db/client.ts";
import { allByFeel, type FeelQuery, gamesThatAre } from "../feel/index.ts";
import { type German, type Reading, readText, withoutSaid } from "./read.ts";

export interface FoundPage extends CatalogPage {
  /** What the text says about company, a platform and years. */
  said: Within | null;
  /** The text without the words that say so, for each of them. One that can't be told apart from the rest is missing. */
  unsaid: { play?: string; platform?: string; years?: string };
  /** Nothing is all that was asked for. These games are, without this one thing. */
  without: Let | null;
}

/** One thing that somebody asked for, and the search without it. */
export interface Let {
  what: "text" | (typeof FILTERS)[number][number];
  /** The words that go, as they were typed. Null for a filter. */
  words: string | null;
  /** The slug of the word that goes, when it is one of those that a game has to feel like. */
  word: string | null;
  query: CatalogQuery;
}

interface Options extends Pick<Beside, "scored"> {
  computer?: Computer | null;
  withPlaces?: boolean;
  today?: Date;
  german?: German | null;
  /** How to find what feels like a game. It compares with all of them, so the site has it done elsewhere. */
  byFeel?: (query: FeelQuery) => Promise<number[]>;
  /** The games that feel as the query says. None when it names something that nobody knows, or when nobody can say it right now. */
  gamesThatFeel?: (query: CatalogQuery) => Promise<number[]>;
}

/** The quality of a name that fits as well as a game that is just barely, or altogether, what somebody means. */
const [BARELY, ALTOGETHER] = [2, 2.8];
/** A genre says less than a fingerprint. */
const BY_GENRE = 2.1;
/** One that has some of the words in its name and is what the others mean comes behind one that has them all there. */
const BY_BOTH = -0.1;
/** Whoever asks for something like a game gets the order of how alike they are, however well known they are. */
const IN_ORDER = 10;
/** What the search lets go of by itself when nothing is found. The age is none of them: it is there for a child. */
const FILTERS = [["play"], ["genre"], ["theme"], ["platform"], ["from", "to"], ["score"], ["words"]] as const;
/** So many words are tried when nothing is found. */
const MOST_TRIED = 6;

/** The list for a query, with what its text means as well. When nothing is all of it, the games come that lack one thing. */
export async function findWished(sql: Database, query: CatalogQuery, options: Options = {}): Promise<FoundPage> {
  const found = await find(sql, query, options);
  const specific = query.play && (query.platform || found.said?.platform || /^[0-9]/.test(query.play));
  if (found.total > 0 || specific || required(found.said)) return found;
  const tries = await Promise.all(waysOut(query, found).map(async (one) => ({ one, found: await find(sql, one.query, options) })));
  // The fewest are the closest to what was asked for: "zelda ps5" is about Zelda, and not about anything on a console.
  const [best] = tries.filter((way) => way.found.total > 0).toSorted((a, b) => a.found.total - b.found.total);
  return best ? { ...best.found, said: found.said, unsaid: found.unsaid, without: best.one } : found;
}

/** A name match or an empty list must not undo the requested capacity or release condition. */
const required = (said: Within | null) => said?.upcoming || said?.play ? said : null;

/** "Zelda ps5" asks for a platform, and then its games count, whatever computer somebody has. */
const wantsPc = ({ computer }: Options, said: Within | null): boolean => !!computer && !said?.platform;

async function find(sql: Database, query: CatalogQuery, options: Options): Promise<FoundPage> {
  const { withPlaces, scored, today = new Date() } = options;
  const reading = query.text ? await readText(sql, query.text, today.getUTCFullYear(), options.german) : null;
  const said = reading?.within ?? null;
  const beside = { computer: options.computer, forPc: wantsPc(options, said), only: query.words || query.feel ? ((await options.gamesThatFeel?.(query)) ?? []) : null, scored };
  const about = { said, unsaid: said ? await withoutSaid(sql, query.text, said, options.german) : {}, without: null };
  // A platform or a year alone is a filter like the others.
  if (reading && said && !reading.wishes && reading.genres.length === 0 && reading.words === "") {
    const page = await findGames(sql, { ...query, text: "", sort: query.sort === "relevance" ? "popular" : query.sort }, today, { ...beside, withPlaces, within: said });
    return { ...page, ...about };
  }
  const meant = reading && (said || reading.wishes || reading.genres.length > 0) ? await gamesMeant(sql, query, reading, { ...options, today }, beside) : null;
  return { ...(await findGames(sql, query, today, { ...beside, withPlaces, meant, within: required(said) })), ...about };
}

async function gamesMeant(sql: Database, query: CatalogQuery, { within, wishes, isAlike, genres, words }: Reading, { today, byFeel }: Options & { today: Date }, beside: Beside): Promise<Meant> {
  if (isAlike && wishes) {
    const addresses = (list: { address: string }[]) => list.map(({ address }) => address);
    const { text: _, sort: __, ...filters } = query;
    const degrees = Object.fromEntries([...wishes.more, ...wishes.less].flatMap(({ address, degree }) => (degree ? [[address, degree]] : [])));
    const ids = await (byFeel ?? ((wish) => allByFeel(sql, wish)))({ ...filters, ...within, page: 1, like: wishes.like.map(({ id }) => id), more: addresses(wishes.more), less: addresses(wishes.less), never: addresses(wishes.never), degrees });
    return { ids, qualities: ids.map((_id, place) => IN_ORDER * (ids.length - place + 1)), isSure: true };
  }
  // "Zelda ps5" finds nothing, and no other Zelda either: it lets go of the console first.
  const isSure = within !== null || words === "";
  const { where, mostGames } = await readFilters(sql, { ...query, text: "" }, { ...beside, within }, today);
  if (mostGames === 0) return { ids: [], qualities: [], isSure };
  const are = wishes && (await gamesThatAre(sql, wishes));
  const ofGenre = genres.length === 0 ? null : genres.map(({ kind, slug }) => sql`${sql(`c.${kind}_ids`)} && array(select id from terms where kind = ${kind} and slug = ${slug})`).reduce((left, right) => sql`${left} and ${right}`);
  const conditions = [
    where,
    ...(are || ofGenre ? [sql`(${are ? sql`are.game_id is not null` : sql`false`} or (${ofGenre ?? sql`false`}))`] : []),
  ].reduce((left, right) => sql`${left} and ${right}`);
  const rows = await sql<{ id: number; quality: number }[]>`
    select c.game_id as id, ${words ? sql`named.quality + ${BY_BOTH}` : are ? sql`coalesce(${BARELY} + ${ALTOGETHER - BARELY} * are.fit, ${BY_GENRE})` : sql`${ofGenre ? BY_GENRE : BARELY}`}::float8 as quality
    from catalog c
    ${are ? sql`left join unnest(${are.ids}::int[], ${are.fits}::float8[]) as are(game_id, fit) using (game_id)` : sql``}
    ${words ? sql`join (select game_id, max(quality) as quality from (${namedWith(sql, words)}) names group by game_id) named using (game_id)` : sql``}
    where ${conditions}
    order by ${are ? sql`are.fit is null, ` : sql``}c.popularity desc limit ${COUNT_LIMIT + 1}`;
  return { ids: rows.map(({ id }) => id), qualities: rows.map(({ quality }) => quality), isSure };
}

/** What stands between the two parts of a text that are left of it. */
function goneFrom(words: string[], rest: string[]): string {
  const from = words.findIndex((word, at) => word !== rest[at]);
  return words.slice(from, from + words.length - rest.length).join(" ");
}

/** Everything that somebody could let go of, one at a time. Nothing when there is only one, because then all games are left. */
function waysOut(query: CatalogQuery, { said, unsaid }: Pick<FoundPage, "said" | "unsaid">): Let[] {
  const filters = FILTERS.filter((names) => names.some((name) => query[name] !== null));
  const chosen = filters.length + (query.age === null ? 0 : 1);
  const feels = query.words ?? [];
  const words = query.text.split(/\s+/).filter(Boolean);
  const without = (gone: string, text: string): Let => ({ what: "text", words: gone, word: null, query: changed(query, { text }) });
  const all: Let[] = [
    ...filters.filter(([name]) => name !== "words" || feels.length === 1).map((names) => ({ what: names[0], words: null, word: names[0] === "words" ? feels[0]! : null, query: changed(query, Object.fromEntries(names.map((name) => [name, null]))) })),
    ...(feels.length > 1 ? feels.map((word) => ({ what: "words" as const, words: null, word, query: changed(query, { words: feels.filter((other) => other !== word) }) })) : []),
    // "On the Switch" goes as a whole.
    ...Object.values(unsaid).filter((rest) => rest !== "").map((rest) => without(goneFrom(words, rest.split(" ")), rest)),
    ...(words.length > 1 ? words.slice(0, MOST_TRIED).map((gone) => without(gone, words.filter((word) => word !== gone).join(" "))) : []),
    ...(words.length > 0 && chosen > 0 ? [{ what: "text" as const, words: query.text, word: null, query: changed(query, { text: "" }) }] : []),
  ];
  return chosen + Math.max(0, feels.length - 1) + (said || words.length > 1 ? words.length : Math.min(1, words.length)) > 1 ? all : [];
}
