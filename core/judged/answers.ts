import { readCatalogQuery } from "../catalog/query.ts";
import type { Database } from "../db/client.ts";
import { type FeelQuery, findByFeel, understand, type Understood } from "../feel/index.ts";
import { readFeel } from "../feel/memory.ts";
import { suggestGames } from "../feel/similar.ts";
import type { SimilarGame } from "../similarity/similar.ts";
import { BLIND } from "../taste/blind-players.ts";
import { levelOf } from "../taste/match.ts";
import { KNOWN, type Player } from "../taste/players.ts";
import { strandsOf } from "../taste/strands.ts";
import { readTaste, type Taste } from "../taste/taste.ts";
import { EMPTY_FORM, type Verdict } from "../taste/verdicts.ts";
import { wallFor } from "../taste/wall.ts";
import { type Question, surfaceOf } from "./lists.ts";

/** So many of the first games are judged. */
export const LOOKED_AT = 12;

/** What somebody with this question gets to see, in order. */
export interface Answer {
  games: number[];
  /** The games that a sentence names. */
  like: number[];
  /** Words of the sentence that nothing fits. The page then doesn't offer the sentence as a whole. */
  left: string[];
}

const NOTHING: Answer = { games: [], like: [], left: [] };
const ANY = readCatalogQuery(new URLSearchParams());

export function answer(sql: Database, question: Question): Promise<Answer> {
  const ways = { feel: byFeel, similar: bySimilar, taste: byTaste };
  return ways[surfaceOf(question.kind)](sql, question.ask);
}

async function byFeel(sql: Database, sentence: string): Promise<Answer> {
  const understood = await understand(sql, sentence);
  const query = queryOf(understood);
  const { games } = await findByFeel(sql, query);
  // Without anything to go by, the page shows the best known games, and they answer nothing.
  const isEmpty = query.like.length + query.more.length + query.less.length + query.never.length === 0;
  return { games: isEmpty ? [] : games.map(({ id }) => id), like: query.like, left: understood.left };
}

/** The extract doesn't know with whom a game can be played, so that choice is left out. The page has no words for "a bit" and "hardly any" yet, so it searches with four amounts: `app/routes/feel-suggest.ts`. */
export function queryOf({ like, more, less, never, among }: Understood): FeelQuery {
  const addresses = (wishes: { address: string }[]) => wishes.map(({ address }) => address);
  return {
    ...ANY, ...among, play: null, like: like.map(({ id }) => id), more: addresses(more), less: addresses(less), never: addresses(never),
    degrees: Object.fromEntries(more.flatMap(({ address, degree }) => (degree === "lots" ? [[address, degree] as const] : []))),
  };
}

async function bySimilar(sql: Database, slug: string): Promise<Answer> {
  const [game] = await sql<{ id: number; items: SimilarGame[] }[]>`
    select g.id, coalesce(s.items, '[]') as items from games g left join similar_games s on s.game_id = g.id where g.slug = ${slug}`;
  if (!game) return NOTHING;
  const suggested = await suggestGames(sql, await readFeel(sql), game.id, game.items);
  return { ...NOTHING, games: suggested.map(({ id }) => id) };
}

/** The first games on the wall of `/for-you`, as `app/taste/answers.server.ts` hangs them. */
async function byTaste(sql: Database, key: string): Promise<Answer> {
  const taste = await tasteFor(sql, key);
  if (!taste) return NOTHING;
  const { gameIds } = taste.feel.prints;
  const shown = await sql<{ id: number }[]>`select game_id as id from catalog where game_id = any(${gameIds}::int[]) and not erotic`;
  const allowed = new Set(shown.map(({ id }) => id));
  const games: number[] = [];
  for (const { row } of wallFor(taste, strandsOf(taste), (one) => allowed.has(gameIds[one]!))) {
    if (games.length === 2 * LOOKED_AT) break;
    if (levelOf(taste, row) !== "hardly") games.push(gameIds[row]!);
  }
  return { ...NOTHING, games };
}

export async function tasteFor(sql: Database, key: string): Promise<Taste | null> {
  const player = playerAt(key);
  if (!player) return null;
  const said = saidBy(player);
  const ids = await sql<{ id: number; slug: string }[]>`select id, slug from games where slug = any(${[...said.keys()]}::text[]) order by id`;
  return readTaste(sql, { ...EMPTY_FORM, games: ids.flatMap(({ id, slug }) => { const verdict = said.get(slug); return verdict ? [{ id, verdict, at: 0 }] : []; }) });
}

export const playerAt = (key: string): Player | undefined => [...KNOWN, ...BLIND].find((one) => one.key === key);

/** What they said by slug, and nothing when there is no such player. */
export const saidBy = (player: Player | undefined): Map<string, Verdict> =>
  new Map((player ? [["loved", player.loved], ["fine", player.fine], ["no", player.notForMe]] as const : []).flatMap(([verdict, slugs]) => slugs.split(" ").map((slug) => [slug, verdict] as const)));

/** The game whose fingerprint speaks for each of these, because a port and its original are one answer. */
export async function slugsOf(sql: Database, ids: number[]): Promise<Map<number, string>> {
  const rows = await sql<{ id: number; slug: string }[]>`
    select g.id, coalesce(j.slug, g.slug) as slug from games g
    left join fingerprint_families f on f.game_id = g.id left join games j on j.id = f.judged_game_id
    where g.id = any(${ids}::int[])`;
  return new Map(rows.map(({ id, slug }) => [id, slug]));
}

/** Which of these games can be found at all: those with a fingerprint. */
export async function findable(sql: Database): Promise<Set<string>> {
  const feel = await readFeel(sql);
  if (!feel) return new Set();
  const rows = await sql<{ slug: string }[]>`select slug from games where id = any(${feel.prints.gameIds}::int[])`;
  return new Set(rows.map(({ slug }) => slug));
}
