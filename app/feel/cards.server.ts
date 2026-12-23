import { cardColumns, type GameCard } from "../../core/catalog/search.ts";
import type { Database } from "../../core/db/client.ts";
import { type FeelPage, type FeelResult, findByFeel, readFeelQuery } from "../../core/feel/index.ts";
import { type Feel, readFeel } from "../../core/feel/memory.ts";
import { readCards } from "../../core/feel/search.ts";
import type { Amount, Labels, Mix, Wish } from "./query.ts";
import { FIRST_CARDS, WORDS } from "./words.ts";

/** One card of the hand: a turn that makes sense now. */
export interface FeelCard extends Wish {
  /** Something that few games have. It leads where nobody would have looked. */
  wild: boolean;
  /** The game that is all about it. It gives the card its colors. */
  game: { id: number; coverImageId: string } | null;
  /** The games on the wall that have it. */
  has: number[];
}

type Turn = Pick<FeelCard, "key" | "amount" | "wild">;

export interface FeelAnswer extends Omit<FeelPage, "ideas"> {
  cards: FeelCard[];
  /** What to call the aspects that `words.ts` doesn't know. */
  labels: Labels;
}

/** Cards from the search in one hand. A wild one comes on top. */
const IN_HAND = 4;
/** From the first on a game is about something, and from the second on one notices it. */
const [PLENTY, NOTICED] = [7, 5];
/** A wild card is about something that at most this share of all games has. */
const RARE = 0.15;
/** From so many covers on, a wall is full. */
const FULL_WALL = 40;

export async function askByFeel(sql: Database, mix: Mix, params: URLSearchParams): Promise<FeelAnswer> {
  const having = (...amounts: Amount[]) => mix.wishes.filter(({ amount }) => amounts.includes(amount)).map(({ key }) => key);
  // The search doesn't know "a lot" yet, so that counts as more.
  const query = { ...readFeelQuery(params), like: mix.like, more: having("more", "lots"), less: having("less"), never: having("never") };
  const [{ ideas, ...page }, feel] = await Promise.all([findByFeel(sql, query), readFeel(sql)]);
  const labels = Object.fromEntries([...page.more, ...page.less, ...page.never, ...ideas].map(({ address, label }) => [address, label.toLowerCase()]));
  if (!feel) return { ...page, cards: [], labels };
  const asked = mix.like.length + mix.wishes.length > 0;
  const games = asked ? page.games : await bestKnown(sql, feel);

  const turns = !asked ? FIRST_CARDS.map((key): Turn => ({ key, amount: "more", wild: false })) : good(ideas).map(({ address, turn }): Turn => ({ key: address, amount: turn === "more" ? "more" : WORDS.get(address)?.dealt.never ? "never" : "less", wild: false }));
  const wild = wildTurns(feel, games, mix);
  const hands: Turn[] = [];
  for (let from = 0; from + IN_HAND <= turns.length; from += IN_HAND) {
    hands.push(...turns.slice(from, from + IN_HAND));
    const odd = wild.shift();
    if (odd) hands.push(odd);
  }
  return { ...page, games, labels, cards: await dress(sql, feel, games, hands.length > 0 ? hands : turns) };
}

/** The ideas that make a good card, and the others only when there are too few. */
function good(ideas: FeelPage["ideas"]): FeelPage["ideas"] {
  const known = ideas.filter(({ address }) => WORDS.get(address)?.byDegree);
  const fits = known.filter(({ address, turn }) => {
    const { more, less, never } = WORDS.get(address)!.dealt;
    return turn === "more" ? more : less || never;
  });
  return fits.length >= IN_HAND ? fits : [...fits, ...known.filter((idea) => !fits.includes(idea))].slice(0, IN_HAND);
}

/** Where nothing is asked for yet, the wall shows what there is. */
async function bestKnown(sql: Database, { prints }: Feel): Promise<FeelResult[]> {
  const cards = await sql<GameCard[]>`
    select ${cardColumns(sql)} from catalog c where c.game_id = any(${prints.gameIds}::int[]) order by c.popularity desc, c.game_id limit ${FULL_WALL}`;
  return cards.map((card) => ({ ...card, fit: 0, reasons: [], lacks: [], unsure: [] }));
}

/** Rare things that some of these games have: a talking cat, a time loop, a ship. */
function wildTurns({ prints }: Feel, games: FeelResult[], mix: Mix): Turn[] {
  const asked = new Set(mix.wishes.map(({ key }) => key));
  const rows = games.map(({ id }) => prints.row.get(id)).filter((row) => row !== undefined);
  return [...WORDS.values()]
    .flatMap((word) => {
      const column = prints.column.get(word.key);
      if (column === undefined || word.byDegree || !word.dealt.more || asked.has(word.key)) return [];
      const has = (row: number) => (prints.value(row, column) ?? 0) >= PLENTY;
      const here = rows.filter(has).length;
      const everywhere = prints.gameIds.filter((_, row) => has(row)).length / prints.size;
      return here > 0 && here < rows.length / 2 && everywhere <= RARE ? [{ key: word.key, amount: "more" as const, wild: true, worth: noise(word.key, mix) }] : [];
    })
    .toSorted((a, b) => b.worth - a.worth);
}

/** Gives every card a picture of its own, and says which covers on the wall it is about. */
async function dress(sql: Database, { prints }: Feel, games: FeelResult[], turns: Turn[]): Promise<FeelCard[]> {
  const value = (id: number, key: string) => {
    const [row, column] = [prints.row.get(id), prints.column.get(key)];
    return row === undefined || column === undefined ? 0 : (prints.value(row, column) ?? 0);
  };
  const near = games.map(({ id }) => id);
  const about = turns.map(({ key }) => {
    const most = (ids: number[]) => ids.filter((id) => value(id, key) >= NOTICED).toSorted((a, b) => value(b, key) - value(a, key)).slice(0, 4);
    return [...most(near), ...most(prints.gameIds)];
  });
  const cards = await readCards(sql, [...new Set(about.flat())]);
  const used = new Set<number>();
  return turns.map((turn, index) => {
    const pictured = about[index]!.flatMap((id) => {
      const imageId = cards.get(id)?.coverImageId;
      return imageId ? [{ id, coverImageId: imageId }] : [];
    });
    const game = pictured.find(({ id }) => !used.has(id)) ?? pictured[0] ?? null;
    if (game) used.add(game.id);
    return { ...turn, game, has: near.filter((id) => value(id, turn.key) >= NOTICED) };
  });
}

/** Between 0 and 1, and always the same for the same search, so that a shared link deals the same cards. */
function noise(key: string, { like, wishes }: Mix): number {
  let hash = 2_166_136_261;
  for (const letter of `${key}|${like.join()}|${wishes.map((wish) => wish.key).join()}`) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16_777_619);
  hash = Math.imul(hash ^ (hash >>> 15), 2_246_822_507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4_294_967_296;
}
