import type { Database } from "../db/client.ts";
import { getAspects, OTHER_WORDS, PLATFORM_NAMES, saysNothing } from "../feel/index.ts";
import { type Completions, plain } from "./complete.ts";
import { GENRE_WORDS } from "./genres.ts";

/** So many of the best known games can be completed. Everybody who goes to the field gets all of them. */
const MOST_NAMES = 2_500;
/** What a kind of game counts beside the names, in their popularity. Hardly any game is as well known as "horror" is as a word. */
const GENRE = 9_000;
const PLATFORM = 5_000;
/** A word for how a game is counts more the more names have it. Nobody types an odd one, such as "drakes" for dragons. */
const [TRAIT, EACH_TENFOLD, USUAL] = [1_000, 300, 40];
/** What a trait is called in the language of the page, where the names of games say nothing about how usual a word is. */
const OWN_NAME = 1_600;
/** Labels of several words are read, and hardly typed. */
const LONG_TRAIT = 100;
const ownWeight = (text: string): number => (text.includes(" ") ? LONG_TRAIT : OWN_NAME);
/** A name without its number or its second part leads on to all of them. */
const SERIES = 1.05;
/** "Zelda" for "The Legend of Zelda", as long as few series have the word. */
const [ONE_WORD, IN_NAMES, SHORTEST] = [0.5, 25, 4];
/** Nobody types so much of a name. */
const LONGEST = 48;
/** A word counts as finished when so many names have it, and one of them is so well known. */
const [COMMON, KNOWN] = [4, 20];

/** What somebody may be typing, the likeliest first. `own` is what the page calls the traits in another language than the list. */
export async function readCompletions(sql: Database, own: string[] = []): Promise<Completions> {
  const [games, groups, words] = await Promise.all([
    sql<{ name: string; popularity: number }[]>`select name, popularity from catalog where not erotic order by popularity desc, game_id limit ${MOST_NAMES}`,
    getAspects(sql),
    sql<{ word: string; names: number }[]>`select word, names::int as names from search_words where names >= ${COMMON} and popularity >= ${KNOWN}`,
  ]);
  const weights = new Map<string, number>();
  const add = (text: string, weight: number) => {
    if (text.length > 2 && text.length <= LONGEST) weights.set(text, Math.max(weight, weights.get(text) ?? 0));
  };
  for (const [at, word] of GENRE_WORDS.entries()) add(word, GENRE - at);
  for (const [at, name] of PLATFORM_NAMES.entries()) add(name, PLATFORM - at);
  const usual = new Map(words.map(({ word, names }) => [word, names]));
  const trait = (word: string) => TRAIT + EACH_TENFOLD * Math.log10(usual.get(word) ?? 1);
  for (const { label } of groups.flatMap(({ aspects }) => aspects)) if (/^[\p{L}\s-]+$/u.test(label) && label.split(" ").length <= 3) add(label.toLowerCase(), label.includes(" ") ? LONG_TRAIT : trait(label.toLowerCase()));
  for (const word of Object.values(OTHER_WORDS).flatMap((said) => said.split(", "))) if ((usual.get(word) ?? 0) >= USUAL && !saysNothing(word)) add(word, trait(word));
  for (const text of own) add(text, ownWeight(text));
  const inNames = Map.groupBy(games.flatMap(({ name, popularity }) => [...new Set(plain(name).split(" "))].map((word) => ({ word, popularity }))), ({ word }) => word);
  for (const { name, popularity } of games) {
    const small = name.toLowerCase();
    add(small, popularity);
    const series = small.replace(/(?:: | - ).+$/, "").replace(/ (?:\d+|[ivx]+)$/, "");
    if (series !== small && !saysNothing(series)) add(series, popularity * SERIES);
  }
  for (const [word, found] of inNames) if (word.length >= SHORTEST && found.length <= IN_NAMES && !saysNothing(word)) add(word, Math.max(...found.map(({ popularity }) => popularity)) * ONE_WORD);
  const known = [...weights].toSorted(([one, a], [other, b]) => b - a || (one < other ? -1 : 1)).map(([text]) => text);
  // Only words that begin others can be taken for unfinished.
  const begin = new Set(known.flatMap((text) => plain(text).split(" ").flatMap((word) => Array.from({ length: Math.max(0, word.length - 2) }, (_, less) => word.slice(0, less + 2)))));
  const finished = words.map(({ word }) => word).filter((word) => begin.has(word));
  return { known: known.join("\n"), whole: finished.filter((word) => !saysNothing(word)).join("\n"), small: finished.filter(saysNothing).join("\n") };
}
