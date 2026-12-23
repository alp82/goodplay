import type { Database } from "../../core/db/client.ts";
import { type FeelPage, type FeelResult, findByFeel, readFeelQuery } from "../../core/feel/index.ts";
import { readCards } from "../../core/feel/search.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { cardColumns, type GameCard } from "../../core/catalog/search.ts";
import { type Amount, type Mix, type Wish } from "./query.ts";
import { WORDS, type Word } from "./words.ts";

/** A card of the hand: one turn that makes sense now. */
export interface Idea extends Wish {
  /** Something odd that few games have. It leads where nobody would have looked. */
  wild: boolean;
  /** The game it is about, which gives the card its picture. */
  game: { id: number; name: string; coverImageId: string | null } | null;
  /** The games on the wall that have it. */
  has: number[];
}

export interface Answer extends FeelPage {
  ideas: Idea[];
  labels: Record<string, string>;
}

/** From this score on a game is about something, and below the other it hardly has it. */
const [PLENTY, HARDLY] = [7, 2];
const HAND = 5;
const HANDS = 4;

/**
 * A stand-in until `core/feel/` has ideas, "never" and "a lot" of its own. It
 * asks the search for more and less, shuts out what must never be there, and
 * looks at what is found for the turns that would split it best.
 */
export async function answer(sql: Database, mix: Mix, params: URLSearchParams): Promise<Answer> {
  const having = (...amounts: Amount[]) => mix.wishes.filter(({ amount }) => amounts.includes(amount)).map(({ key }) => key);
  const page = await findByFeel(sql, { ...readFeelQuery(params), like: mix.like, more: having("more", "lots"), less: having("less", "never") });
  const labels = Object.fromEntries([...page.more, ...page.less].map(({ address, label }) => [address, label]));
  const feel = await readFeel(sql);
  if (!feel) return { ...page, ideas: [], labels };
  const { prints } = feel;
  const value = (row: number, key: string) => {
    const column = prints.column.get(key);
    return column === undefined ? null : prints.value(row, column);
  };
  const rowOf = (id: number) => prints.row.get(id);
  const never = having("never");
  const found = mix.like.length + mix.wishes.length > 0 ? page.games : await bestKnown(sql, prints.gameIds);
  const games = found.filter(({ id }) => {
    const row = rowOf(id);
    return row === undefined || never.every((key) => (value(row, key) ?? 0) <= HARDLY);
  });

  // What stands on the wall decides what is worth asking next. Without a search that is everything.
  const wall = games.map(({ id }) => id).filter((id) => rowOf(id) !== undefined);
  const pool = wall.length > 0 ? wall : prints.gameIds;
  const asked = new Set(mix.wishes.map(({ key }) => key));
  const start = mix.like.map(rowOf).find((row) => row !== undefined);
  const share = (ids: number[], key: string, least: number) => ids.filter((id) => (value(rowOf(id)!, key) ?? 0) >= least).length / Math.max(1, ids.length);

  const turns: { word: Word; amount: Amount; worth: number; wild: boolean }[] = [];
  for (const word of WORDS.values()) {
    if (asked.has(word.key) || !prints.column.has(word.key)) continue;
    const here = share(pool, word.key, PLENTY);
    const everywhere = share(prints.gameIds, word.key, PLENTY);
    const chance = noise(word.key, mix);
    const has = start === undefined ? 0 : (value(start, word.key) ?? 0);
    if (word.dealt.more && has < PLENTY && here > 0) {
      const splits = 1 - Math.abs(here - 0.3) / 0.7;
      const rare = 1 - everywhere;
      if (word.byDegree) turns.push({ word, amount: "more", worth: splits * rare + chance * 0.5, wild: false });
      else if (everywhere < 0.2) turns.push({ word, amount: "more", worth: rare * 0.6 + chance, wild: true });
    }
    const some = share(pool, word.key, 5);
    if ((word.dealt.less || word.dealt.never) && some > 0.2) {
      turns.push({ word, amount: word.dealt.never ? "never" : "less", worth: some + chance * 0.6, wild: false });
    }
  }
  turns.sort((a, b) => b.worth - a.worth);
  const ideas = deal(turns).map(({ word, amount, wild }) => {
    const ranked = pool.toSorted((a, b) => (value(rowOf(b)!, word.key) ?? 0) - (value(rowOf(a)!, word.key) ?? 0));
    return { key: word.key, amount, wild, about: ranked.slice(0, 6), has: wall.filter((id) => (value(rowOf(id)!, word.key) ?? 0) >= 5) };
  });
  const cards = await readCards(sql, [...new Set(ideas.flatMap(({ about }) => about))]);
  const used = new Set<number>();
  return {
    ...page, games, labels,
    ideas: ideas.map(({ about, ...idea }) => {
      const known = about.map((id) => cards.get(id)).filter((card): card is GameCard => card !== undefined && card.coverImageId !== null);
      const game = known.find(({ id }) => !used.has(id)) ?? known[0];
      if (game) used.add(game.id);
      return { ...idea, game: game ? { id: game.id, name: game.name, coverImageId: game.coverImageId } : null };
    }),
  };
}

/** Where nothing is asked for yet, the wall shows what there is to turn. */
async function bestKnown(sql: Database, ids: number[]): Promise<FeelResult[]> {
  const cards = await sql<GameCard[]>`
    select ${cardColumns(sql)} from catalog c where c.game_id = any(${ids}::int[]) order by c.popularity desc, c.game_id limit 40`;
  return cards.map((card) => ({ ...card, fit: 0, reasons: [], lacks: [] }));
}

/** Several hands: in each three turns to more of something, one away from something, and one wild. Never two of a kind. */
function deal<T extends { word: Word; amount: Amount; wild: boolean }>(turns: T[]): T[] {
  const left = new Set(turns);
  const dealt: T[] = [];
  for (let hand = 0; hand < HANDS; hand += 1) {
    const kinds = new Set<string>();
    const take = (fits: (turn: T) => boolean) => {
      const next = [...left].find((turn) => fits(turn) && !kinds.has(turn.word.group));
      if (!next) return;
      left.delete(next);
      kinds.add(next.word.group);
      dealt.push(next);
    };
    const more = (turn: T) => turn.amount === "more" && !turn.wild;
    for (let card = 0; card < HAND - 2; card += 1) take(more);
    take((turn) => turn.amount !== "more");
    take((turn) => turn.wild);
    while (kinds.size < HAND && [...left].some((turn) => more(turn) && !kinds.has(turn.word.group))) take(more);
  }
  return dealt;
}

/** Between 0 and 1, and always the same for the same search, so that a shared link deals the same cards. */
function noise(key: string, { like, wishes }: Mix): number {
  let hash = 2_166_136_261;
  for (const letter of `${key}|${like.join()}|${wishes.map((wish) => wish.key).join()}`) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16_777_619);
  hash = Math.imul(hash ^ (hash >>> 15), 2_246_822_507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4_294_967_296;
}
