import { readCatalogQuery } from "../../core/catalog/query.ts";
import { cardColumns, type GameCard, readFilter } from "../../core/catalog/search.ts";
import type { Database } from "../../core/db/client.ts";
import type { Fingerprints } from "../../core/feel/fingerprints.ts";
import { type FeelPage, type FeelQuery, type FeelResult, findByFeel } from "../../core/feel/index.ts";
import { type Feel, readFeel } from "../../core/feel/memory.ts";
import type { OwnFit } from "../../core/feel/search.ts";
import { judgedAs } from "./judged.server.ts";
import type { Amount, Labels, Mix, Wish } from "./query.ts";
import { FIRST_IDEAS, WORDS } from "./words.ts";

/** A change of the search that makes sense now. */
export interface Idea extends Wish {
  /** The games on the wall that have it. */
  has: number[];
}

export interface FeelAnswer extends Omit<FeelPage, "ideas"> {
  /** In rows, of which the page shows one at a time. */
  ideas: Idea[][];
  /** What to call the aspects that `words.ts` doesn't know. */
  labels: Labels;
}

/** Ideas from the search in one row. An odd one comes last. */
const IN_ROW = 4;
/** From the first on a game is about something, and from the second on one notices it. */
export const [PLENTY, NOTICED] = [7, 5];
/** An odd idea is something that at most this share of all games has. It leads where nobody would have looked. */
const RARE = 0.15;
/** From so many covers on, a wall is full. */
const FULL_WALL = 40;

/** One page of the wall for a search, and the ideas that could change it next. `own` puts the games first that also fit somebody's taste. */
export async function askByFeel(sql: Database, mix: Mix, page: number, own?: OwnFit): Promise<FeelAnswer> {
  const query = queryFor(mix, page);
  const [{ ideas, ...answer }, feel] = await Promise.all([findByFeel(sql, query, own), readFeel(sql)]);
  const labels = Object.fromEntries([...answer.more, ...answer.less, ...answer.never, ...ideas].map(({ address, label }) => [address, label.toLowerCase()]));
  if (!feel) return { ...answer, ideas: [], labels };
  const asked = mix.like.length + mix.wishes.length > 0;
  const games = asked ? answer.games : await bestKnown(sql, feel, query);

  const judged = await judgedAs(sql, games.map(({ id }) => id));
  const hung = games.map(({ id }) => ({ id, row: feel.prints.row.get(judged(id)) }));

  // The demo has a list of its own, without any of the first ones.
  const first = FIRST_IDEAS.filter((key) => feel.prints.column.has(key));
  const usual = asked || first.length < IN_ROW ? good(ideas, mix).map(asWish) : first.map((key): Wish => ({ key, amount: "more" }));
  const rows = inRows(usual, oddIdeas(feel, hung, mix));
  return { ...answer, games, labels, ideas: rows.map((row) => row.map((wish) => ({ ...wish, has: haveIt(feel, hung, wish.key) }))) };
}

function queryFor({ like, wishes, among }: Mix, page: number): FeelQuery {
  const having = (...amounts: Amount[]) => wishes.filter(({ amount }) => amounts.includes(amount)).map(({ key }) => key);
  return {
    ...readCatalogQuery(new URLSearchParams()), ...among, page, like,
    more: having("more", "lots"), less: having("less"), never: having("never"),
    degrees: Object.fromEntries(having("lots").map((key) => [key, "lots" as const])),
  };
}

/** Full rows with one odd idea each, and a last one where odd ideas fill up what is left. */
function inRows(usual: Wish[], odd: Wish[]): Wish[][] {
  const full = Math.max(1, Math.floor(usual.length / IN_ROW));
  const rows = Array.from({ length: full }, (_, row) => [...usual.slice(row * IN_ROW, (row + 1) * IN_ROW), ...odd.slice(row, row + 1)]);
  const last = [...usual.slice(full * IN_ROW), ...odd.slice(full)].slice(0, IN_ROW + 1);
  return [...rows, ...(last.length >= IN_ROW ? [last] : [])].filter((row) => row.length > 0);
}

const asWish = ({ address, turn }: FeelPage["ideas"][number]): Wish => ({ key: address, amount: turn === "more" ? "more" : WORDS.get(address)?.offered.never ? "never" : "less" });

/** The ideas that anybody understands at once, and the others only when there are too few. */
function good(ideas: FeelPage["ideas"], { wishes }: Mix): FeelPage["ideas"] {
  // "Robots" is a broad word and one for the world a game is set in. Nobody should be offered what they asked for.
  const said = new Set(wishes.map(({ key }) => WORDS.get(key)?.text));
  const known = ideas.filter(({ address, kind }) => {
    const word = WORDS.get(address);
    return (word?.byDegree ?? kind === "score") && !(word && said.has(word.text));
  });
  const fits = known.filter(({ address, turn }) => {
    const offered = WORDS.get(address)?.offered;
    return !offered || (turn === "more" ? offered.more : offered.less || offered.never);
  });
  return fits.length >= IN_ROW ? fits : [...fits, ...known.filter((idea) => !fits.includes(idea))].slice(0, IN_ROW);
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
function oddIdeas({ prints }: Feel, hung: Hung[], mix: Mix): Wish[] {
  const asked = new Set(mix.wishes.map(({ key }) => key));
  const rows = hung.flatMap(({ row }) => row ?? []);
  return [...WORDS.values()]
    .flatMap((word) => {
      const column = prints.column.get(word.key);
      if (column === undefined || word.byDegree || !word.offered.more || asked.has(word.key)) return [];
      const here = rows.filter((row) => (prints.value(row, column) ?? 0) >= PLENTY).length;
      return here > 0 && here < rows.length / 2 && shareWith(prints, column) <= RARE ? [{ key: word.key, worth: noise(word.key, mix) }] : [];
    })
    .toSorted((a, b) => b.worth - a.worth)
    .map(({ key }) => ({ key, amount: "more" }));
}

const shares = new WeakMap<Fingerprints, Map<number, number>>();

/** The share of all games that are about it. It is the same for every search, until there are new fingerprints. */
function shareWith(prints: Fingerprints, column: number): number {
  let known = shares.get(prints);
  if (!known) shares.set(prints, (known = new Map()));
  let share = known.get(column);
  if (share === undefined) {
    let games = 0;
    for (let row = 0; row < prints.size; row += 1) if ((prints.value(row, column) ?? 0) >= PLENTY) games += 1;
    known.set(column, (share = games / prints.size));
  }
  return share;
}

/** The games on the wall where one notices it. */
function haveIt({ prints }: Feel, hung: Hung[], key: string): number[] {
  const column = prints.column.get(key);
  return column === undefined ? [] : hung.flatMap(({ id, row }) => (row !== undefined && (prints.value(row, column) ?? 0) >= NOTICED ? [id] : []));
}

/** Between 0 and 1, and always the same for the same search, so that a shared link brings the same ideas. */
function noise(key: string, { like, wishes }: Mix): number {
  let hash = 2_166_136_261;
  for (const letter of `${key}|${like.join()}|${wishes.map((wish) => wish.key).join()}`) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16_777_619);
  hash = Math.imul(hash ^ (hash >>> 15), 2_246_822_507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4_294_967_296;
}
