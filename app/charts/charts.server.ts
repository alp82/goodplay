import { bestOfYears, countForPc, countLeft, sceneOf, type YearBest } from "../../core/catalog/charts.ts";
import type { FilterOptions } from "../../core/catalog/overview.ts";
import { canBeUnknown, type CatalogQuery, looksFor } from "../../core/catalog/query.ts";
import { cardsOf, type GameCard } from "../../core/catalog/search.ts";
import type { Computer } from "../../core/computer/index.ts";
import type { FoundPage } from "../../core/find/index.ts";
import { visitorOf } from "../calculating/ask.server.ts";
import { keep } from "../calculating/kept.ts";
import { sql } from "../database.server.ts";
import { findWished, gamesThatFeel, hasMoreThatFeel } from "../wished.server.ts";
import { chosenWords, feelingOf, titleOf } from "./title.server.ts";
import type { ChosenWord } from "./title.ts";

/** Games that nobody can say yet how good they are, however many there are. */
export interface Rest {
  games: GameCard[];
  total: number;
  hasMoreThanTotal: boolean;
}
/** What a page shows of the words that somebody has chosen, and of a sentence by feel. */
export interface Feels {
  words: ChosenWord[];
  feeling: string;
}
const NO_REST: Rest = { games: [], total: 0, hasMoreThanTotal: false };

/** The names of the games that a sentence by feel begins with. */
async function namesIn(feel: string | null): Promise<Map<number, string>> {
  const like = new URLSearchParams(feel ?? "").getAll("like").map(Number);
  return new Map((await cardsOf(sql, like)).map(({ id, name }) => [id, name]));
}

/** What somebody has chosen of how a game feels: the words, and whatever else a sentence says. */
export async function chosenFeel({ words, feel }: Pick<CatalogQuery, "words" | "feel">): Promise<Feels> {
  return { words: chosenWords(words), feeling: feel ? feelingOf(feel, await namesIn(feel)) : "" };
}

type Lists = Omit<NonNullable<Parameters<typeof findWished>[2]>, "scored">;
/** Only games with a complete score. When there are none, it lets go of something that was asked for. */
export const findScored = (query: CatalogQuery, request: Request, how: Lists = {}) => findWished(query, request, { withPlaces: false, ...how, scored: true });
/** All the others, the best known first. */
export const findUnscored = (query: CatalogQuery, request: Request, how: Lists = {}) => findWished({ ...query, sort: query.text ? "relevance" : "popular" }, request, { withPlaces: false, ...how, scored: false });

/** Both parts of the best games. Letting go of something that was asked for is the last way out, and with games in the rest nobody needs it. */
export function bothParts(scored: Omit<FoundPage, "placed">, unscored: FoundPage | null) {
  const rest = restOf(unscored);
  return { found: scored.without !== null && rest.total > 0 ? { ...scored, games: [], total: 0, hasMoreThanTotal: false, pageCount: 0, without: null } : scored, rest };
}

/** What Charts show of games: the list, and all around it that comes from it. With a computer, only what there is for one. */
export type Hanging = Awaited<ReturnType<typeof readHanging>>;
export async function readHanging(query: CatalogQuery, request: Request, computer: Computer | null = null) {
  const isBest = query.sort === "best";
  const isStart = query.page === 1;
  const mayAsk = isStart && canBeUnknown(query.play);
  const how = { computer, withPlaces: false };
  const first = isBest ? findScored(query, request, how) : findWished(query, request, how);
  const [{ placed: _, ...scored }, unscored, years, others, all, isCut] = await Promise.all([
    first,
    isBest ? findUnscored({ ...query, page: 1 }, request, how) : null,
    isStart ? readYears(query, request, computer, first) : [],
    mayAsk ? findWished({ ...query, perhaps: !query.perhaps }, request, how) : null,
    looksFor(query) ? null : computer ? countAllForPc() : countLeft(sql, query),
    hasMoreThatFeel(query, visitorOf(request)),
  ]);
  const { found, rest } = bothParts(scored, unscored);
  const [winner] = found.games;
  return {
    found, rest,
    years: withFirst(years, query, winner),
    count: all ?? { count: found.total + rest.total, isMore: isCut || found.hasMoreThanTotal || rest.hasMoreThanTotal },
    others: someOf(others),
    scene: winner && isStart ? await sceneOf(sql, winner.id) : null,
  };
}

/** Counting them takes a tenth of a second, and they are the same for every computer. */
const countAllForPc = keep(async () => ({ count: await countForPc(sql), isMore: false }));

/**
 * What Charts show for a query. Among the best ones stand only games with a
 * complete score. The others that somebody asked for come behind the last of
 * them, the best known first, and never with a place in the order.
 */
export async function readCharts(query: CatalogQuery, options: FilterOptions, request: Request) {
  const [{ rest, ...hanging }, feels] = await Promise.all([readHanging(query, request), chosenFeel(query)]);
  const isLast = query.page >= hanging.found.pageCount;
  return { query, ...hanging, rest: isLast ? rest : NO_REST, feels, title: titleOf(query, options, feels.feeling) };
}

type Read = FoundPage | null;
const restOf = (read: Read): Rest => (read?.without === null ? { games: read.games, total: read.total, hasMoreThanTotal: read.hasMoreThanTotal } : NO_REST);
const someOf = (read: Read) => (read?.without === null && read.total > 0 ? { total: read.total, hasMoreThanTotal: read.hasMoreThanTotal } : null);

/** Each year has its winner, whichever years were chosen. A platform that the text names brings back games that run on no computer. */
const readYears = async (query: CatalogQuery, request: Request, computer: Computer | null, list: Promise<FoundPage>) =>
  bestOfYears(sql, computer && query.text ? { ...query, platform: query.platform ?? (await list).said?.platform ?? null } : query, { computer, only: query.words || query.feel ? await gamesThatFeel({ ...query, from: null, to: null }, visitorOf(request)) : null });

/** Asked for one year alone, a sentence finds more games of it. The first of those is its winner. */
const withFirst = (years: YearBest[], { feel, from, to, sort }: CatalogQuery, first: GameCard | undefined): YearBest[] =>
  feel && first && sort === "best" ? years.map((one) => (one.year === from && from === to ? { ...one, id: first.id, coverImageId: first.coverImageId } : one)) : years;
