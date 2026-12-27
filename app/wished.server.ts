import type { Computer } from "../core/computer/index.ts";
import type { CatalogQuery } from "../core/catalog/query.ts";
import { MOST_RESULTS } from "../core/feel/index.ts";
import { type FoundPage, findWished as find } from "../core/find/index.ts";
import { calculateForPage, type Visitor, visitorOf } from "./calculating/ask.server.ts";
import { sql } from "./database.server.ts";
import { type Mix, mixPart, readMix } from "./feel/query.ts";
import { germanReader } from "./feel/german.server.ts";
import { traitCalled } from "./feel/names.server.ts";
import { keepAnswers } from "./keep-answers.server.ts";
import { inOwnTitles } from "./titles.server.ts";
import { gamesWith } from "./word-planet.server.ts";

/** What a sentence is compared for: the words and the sentence, and which games may hang at all. */
type Feels = Pick<CatalogQuery, "words" | "feel" | "play" | "age" | "platform" | "from" | "to" | "upcoming" | "perhaps">;

/** A page asks for the same games several times, for its list, its count and its line, and the planet of words for its walls. The workers are asked once. */
const readFit = keepAnswers((asked, visitor) => calculateForPage("allOf", { mix: readMix(new URLSearchParams(asked)) }, visitor));

/** All games that fit a sentence, the best first. Only the best of them are named, so the platform and the years have to be known to whoever compares. */
export async function allThatFit({ me: _, ...mix }: Mix, visitor: Visitor): Promise<number[]> {
  return (await readFit(mixPart(mix), visitor)) ?? [];
}

const sentenceOf = (feel: string, { play, age, platform, from, to, upcoming, perhaps }: Feels): Mix => ({ ...readMix(new URLSearchParams(feel)), among: { play: perhaps ? null : play, age, platform, from, to, ...(upcoming && { upcoming }) } });

/** The games that have all of the words, and fit the sentence. What a sentence means is compared with all games, so a worker does that. */
export async function gamesThatFeel(query: Feels, visitor: Visitor): Promise<number[]> {
  const { words, feel } = query;
  const having = words && ((await gamesWith(words)) ?? []);
  if (!feel) return having ?? [];
  const fit = await allThatFit(sentenceOf(feel, query), visitor);
  const has = having && new Set(having);
  return has ? fit.filter((id) => has.has(id)) : fit;
}

/** A sentence names the games that fit best, and more would fit. Then nobody knows how many there are. */
export const hasMoreThatFeel = async (query: Feels, visitor: Visitor): Promise<boolean> => query.feel !== null && (await allThatFit(sentenceOf(query.feel, query), visitor)).length >= MOST_RESULTS;

/** The games that somebody asks for on "All games" and in "Top games". */
export async function findWished(query: CatalogQuery, request: Request, options: { computer?: Computer | null; withPlaces?: boolean; scored?: boolean } = {}): Promise<FoundPage> {
  const reader = await germanReader();
  const found = await find(sql, query, { withPlaces: true, ...options, german: reader && { reader, traitCalled }, gamesThatFeel: (feels) => gamesThatFeel(feels, visitorOf(request)), byFeel: (wish) => calculateForPage("alike", wish, visitorOf(request)) });
  return { ...found, games: await inOwnTitles(found.games) };
}
