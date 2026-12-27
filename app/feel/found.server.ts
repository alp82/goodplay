import { countLeft, type Left, passing } from "../../core/catalog/charts.ts";
import { type CatalogQuery, looksFor, MOST_WORDS, readCatalogQuery, type Side } from "../../core/catalog/query.ts";
import { MOST_RESULTS } from "../../core/feel/index.ts";
import type { TasteForm } from "../../core/taste/verdicts.ts";
import { calculate, type Visitor } from "../calculating/ask.server.ts";
import { countAllForPc } from "../computer/count.server.ts";
import { sql } from "../database.server.ts";
import { gamesThatFeel, hasMoreThatFeel } from "../wished.server.ts";
import { gamesWith } from "../word-planet.server.ts";
import { wordAt } from "../word-planet/words.ts";
import { amongParams, isEmptyMix, type Mix, mixPart } from "./query.ts";
import * as say from "../texts/feel.ts";
import { gamesLeft } from "../texts/lists.ts";
import { inDigits } from "../../core/language.ts";

/** A sentence that only names words of the planet says the same as choosing those words, and nobody should get other games for it. */
function wordsIn({ like, wishes }: Mix): string[] | null {
  if (like.length > 0 || wishes.length === 0 || wishes.length > MOST_WORDS) return null;
  const slugs = wishes.flatMap(({ key, amount }) => (amount === "more" ? (wordAt(key)?.slug ?? []) : []));
  return slugs.length === wishes.length ? slugs : null;
}

/** What "Top games" and "All games" would have to show for the same games. `open` are the words that are open on the planet, by their slugs. */
export function queryOf(mix: Mix, open: string[], side: Side): CatalogQuery {
  const beside = { ...readCatalogQuery(new URLSearchParams(amongParams(mix.among))), side };
  const said = wordsIn(mix);
  const words = [...new Set([...open, ...(said ?? [])])];
  return { ...beside, words: words.length > 0 ? words : null, feel: said || isEmptyMix(mix) ? null : readCatalogQuery(new URLSearchParams(mixPart(mix))).feel };
}

/** How many games are left on the planet of words. Null while nobody can say which games have a word. */
export async function leftByFeel(query: CatalogQuery, visitor: Visitor, forPc = false): Promise<Left | null> {
  if (query.words && (await gamesWith(query.words)) === null) return null;
  if (!query.words && !query.feel) return forPc && !looksFor(query) ? countAllForPc() : countLeft(sql, query, { forPc });
  const [left, isMore] = await Promise.all([gamesThatFeel(query, visitor).then((only) => countLeft(sql, query, { only, forPc })), hasMoreThatFeel(query, visitor)]);
  return { ...left, isMore: left.isMore || (isMore && left.count > 0) };
}

/** Of what the line leaves only the games that suit somebody, the best first. Null while too little is known about them. */
export async function ownByFeel(mix: Mix, form: TasteForm, visitor: Visitor, forPc = false): Promise<{ games: number[]; isMore: boolean } | null> {
  const query = queryOf(mix, [], "both");
  const [suits, having] = await Promise.all([calculate("allForMe", { mix, form }, visitor), query.words && gamesWith(query.words)]);
  if (!suits) return null;
  const has = having && new Set(having);
  const passes = new Set(await passing(sql, query, has ? suits.filter((id) => has.has(id)) : suits, { forPc }));
  return { games: suits.filter((id) => passes.has(id)), isMore: suits.length >= MOST_RESULTS };
}

/** How many of those have the words that are open as well. */
export async function leftOfOwn({ games, isMore }: { games: number[]; isMore: boolean }, open: string[]): Promise<Left | null> {
  const having = open.length > 0 ? await gamesWith(open) : games;
  if (!having) return null;
  const count = new Set(having).intersection(new Set(games)).size;
  return { count, isMore: isMore && count > 0 };
}

/** A word's ranked page can be shorter than its membership and can contain near misses. Only name games that belong to the filtered set. */
export async function wordDetails(query: CatalogQuery, visitor: Visitor, left: Left, games: { id: number; name: string }[], hidden: boolean) {
  const members = new Set(await gamesThatFeel(query, visitor));
  const shown = games.filter(({ id }) => members.has(id));
  const allowed = new Set(await passing(sql, query, shown.map(({ id }) => id)));
  const matches = shown.filter(({ id }) => allowed.has(id));
  const names = hidden ? [] : matches.slice(0, 3).map(({ name }) => name);
  const all = `${inDigits(left.count)}${left.isMore ? "+" : ""} ${gamesLeft(left.count, false)}`;
  const selection = matches.length < left.count || left.isMore ? say.found.showing(matches.length, all) : `${all}.`;
  return {
    description: say.found.including(all, names),
    selection: selection + (matches.length === games.length ? "" : matches.length ? say.found.othersClose : say.found.theseClose),
  };
}
