import { readCatalogQuery } from "../../core/catalog/query.ts";
import { cardColumns, type GameCard, readFilter } from "../../core/catalog/search.ts";
import type { Database } from "../../core/db/client.ts";
import { type FeelPage, type FeelQuery, type FeelResult, findByFeel } from "../../core/feel/index.ts";
import { type Feel, readFeel } from "../../core/feel/memory.ts";
import { type OwnFit, readCards } from "../../core/feel/search.ts";
import { judgedAs } from "./judged.server.ts";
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
  examples: Example[];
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

/** A whole search to begin with, for somebody who has no idea what one could ask for. */
interface Example {
  says: string;
  wishes: Wish[];
}

const EXAMPLES: Example[] = [
  { says: "Loneliness and tension, on a ship", wishes: [{ key: "feel.loneliness", amount: "more" }, { key: "feel.tension", amount: "more" }, { key: "world.places.ship", amount: "more" }] },
  { says: "A lot of calm, for ten minutes", wishes: [{ key: "feel.calm", amount: "lots" }, { key: "shape.sitting.m5_15", amount: "more" }] },
  { says: "Glorious chaos, but no gore", wishes: [{ key: "feel.mayhem", amount: "lots" }, { key: "warnings.gore", amount: "never" }] },
];

/** One page of the wall for a sentence, and the cards that could change it next. `own` puts the games first that also fit somebody's taste. */
export async function askByFeel(sql: Database, mix: Mix, page: number, own?: OwnFit): Promise<FeelAnswer> {
  const query = queryFor(mix, page);
  const [{ ideas, ...answer }, feel] = await Promise.all([findByFeel(sql, query, own), readFeel(sql)]);
  const labels = Object.fromEntries([...answer.more, ...answer.less, ...answer.never, ...ideas].map(({ address, label }) => [address, label.toLowerCase()]));
  if (!feel) return { ...answer, cards: [], examples: [], labels };
  // The demo has a list of its own, without any of these.
  const examples = EXAMPLES.filter(({ wishes }) => wishes.every(({ key }) => feel.prints.column.has(key)));
  const asked = mix.like.length + mix.wishes.length > 0;
  const games = asked ? answer.games : await bestKnown(sql, feel, query);

  const judged = await judgedAs(sql, games.map(({ id }) => id));
  const hung = games.map(({ id }) => ({ id, row: feel.prints.row.get(judged(id)) }));

  const first = FIRST_CARDS.filter((key) => feel.prints.column.has(key));
  const turns = asked || first.length < IN_HAND ? good(ideas, mix).map(asTurn) : first.map((key): Turn => ({ key, amount: "more", wild: false }));
  const wild = wildTurns(feel, hung, mix);
  const hands: Turn[] = [];
  for (let from = 0; from + IN_HAND <= turns.length; from += IN_HAND) {
    hands.push(...turns.slice(from, from + IN_HAND));
    const odd = wild.shift();
    if (odd) hands.push(odd);
  }
  return { ...answer, games, examples, labels, cards: await dress(sql, feel, hung, hands.length > 0 ? hands : turns) };
}

function queryFor({ like, wishes, among }: Mix, page: number): FeelQuery {
  const having = (...amounts: Amount[]) => wishes.filter(({ amount }) => amounts.includes(amount)).map(({ key }) => key);
  return {
    ...readCatalogQuery(new URLSearchParams()), ...among, page, like,
    more: having("more", "lots"), less: having("less"), never: having("never"),
    degrees: Object.fromEntries(having("lots").map((key) => [key, "lots" as const])),
  };
}

const asTurn = ({ address, turn }: FeelPage["ideas"][number]): Turn => ({
  key: address, amount: turn === "more" ? "more" : WORDS.get(address)?.dealt.never ? "never" : "less", wild: false,
});

/** The ideas that make a good card, and the others only when there are too few. */
function good(ideas: FeelPage["ideas"], { wishes }: Mix): FeelPage["ideas"] {
  // "Robots" is a broad word and one for the world a game is set in. Nobody should be offered what they asked for.
  const said = new Set(wishes.map(({ key }) => WORDS.get(key)?.text));
  const known = ideas.filter(({ address, kind }) => {
    const word = WORDS.get(address);
    return (word?.byDegree ?? kind === "score") && !(word && said.has(word.text));
  });
  const fits = known.filter(({ address, turn }) => {
    const dealt = WORDS.get(address)?.dealt;
    return !dealt || (turn === "more" ? dealt.more : dealt.less || dealt.never);
  });
  return fits.length >= IN_HAND ? fits : [...fits, ...known.filter((idea) => !fits.includes(idea))].slice(0, IN_HAND);
}

/** A game on the wall, and where its fingerprint is. */
interface Hung {
  id: number;
  row: number | undefined;
}

/** Where nothing is asked for yet, the wall shows what there is. */
async function bestKnown(sql: Database, { prints }: Feel, query: FeelQuery): Promise<FeelResult[]> {
  const { where } = await readFilter(sql, { ...query, text: "", sort: "popular" }, new Date());
  const cards = await sql<GameCard[]>`
    select ${cardColumns(sql)} from catalog c where c.game_id = any(${prints.gameIds}::int[]) and ${where} order by c.popularity desc, c.game_id limit ${FULL_WALL}`;
  return cards.map((card) => ({ ...card, fit: 0, reasons: [], lacks: [], unsure: [] }));
}

/** Rare things that some of these games have: a talking cat, a time loop, a ship. */
function wildTurns({ prints }: Feel, hung: Hung[], mix: Mix): Turn[] {
  const asked = new Set(mix.wishes.map(({ key }) => key));
  const rows = hung.flatMap(({ row }) => row ?? []);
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
async function dress(sql: Database, { prints }: Feel, hung: Hung[], turns: Turn[]): Promise<FeelCard[]> {
  const own = new Map(hung.map(({ id, row }) => [id, row]));
  const value = (id: number, key: string) => {
    const [row, column] = [own.get(id) ?? prints.row.get(id), prints.column.get(key)];
    return row === undefined || column === undefined ? 0 : (prints.value(row, column) ?? 0);
  };
  const near = hung.map(({ id }) => id);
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
