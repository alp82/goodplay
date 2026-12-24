import { normalizeName } from "../catalog/names.ts";
import { readCatalogQuery } from "../catalog/query.ts";
import { type CatalogResult, findGames, type GameCard, namesOfSome } from "../catalog/search.ts";
import { countSlips } from "../catalog/spelling.ts";
import type { Database } from "../db/client.ts";
import { phraseAround, phrasesOf, sayingOf } from "./phrases.ts";
import { saysNothing, type Vocabulary, wordsOf } from "./vocabulary.ts";

/** The games that a piece of a sentence names, and the rest of it. */
export interface Named {
  games: GameCard[];
  after: string;
  /** The words of the text that name them. */
  called: string[];
}

/** A name goes on until one of these. */
const AFTER_NAME = /\s+(?:with|without|only|just|except|minus|where|that|which|set in|if|when|made|instead of|rather than|mit|ohne)\s+/i;
/** "Alone in the Dark" has one of these in its name, and "Tetris on the bus" hasn't. */
const IN_NAMES = /\s+(?:in|on|for|from|as|at|about)\s+/i;
/** Two games in one, without "like" before them. */
const MEETS = /\s+(?:meets|crossed with|mixed with)\s+/i;
/** From so many votes on, a game is what people mean by its name. */
const WELL_KNOWN = 20;
/** And from so many on, it is so in the middle of a sentence that doesn't say it names one. */
const FAMOUS = 500;
/** A single word is the name of a game only when so many know it: "Rust" and "Hades" are, and "Boring" isn't. */
const FAMOUS_BY_ONE_WORD = 10_000;
/** "Portal, but longer" means the game, and "Snow, but cozy" is about snow. */
const FAMOUS_AS_A_THING = 20_000;
/** Two or three words that hold something strange are hardly anything else. */
const KNOWN_BY_WORDS = 50;
/** "No mercy" is a wish, and "No Man's Sky" a game. */
const REFUSAL = /^(?:no|not|never|without)\s/i;
/** "Skyrim" is only a part of the whole name. */
const FAMOUS_BY_A_PART = 200_000;
/** "Zelda" is also the first one from 1986. The best known of the series is meant when it is so many times better known. */
const FAR_BETTER_KNOWN = 3;
/** A name may have one wrong letter in so many. */
const LETTERS_PER_SLIP = 5;
/** "The old SSX" is called "SSX". */
const BEFORE_NAME = /^(?:the\s+)?(?:(?:good\s+)?old|older|first|original|classic|new|newer|newest)\s+/i;
/** What stands behind a name: "Hitman style", "Thief-like". */
const LIKE_THAT = new Set(["style", "styled", "like", "likes", "esque", "type", "clone", "clones"]);
const LONGEST_NAME = 4;
const SHORTEST_WORD = 4;

/** "Oxenfree but scarier" names a game without saying so, and "Tetris where you work together" as well. */
export async function nameFirst(sql: Database, vocabulary: Vocabulary, part: string, isAll: boolean, isBeforeBut: boolean): Promise<Named> {
  const says = sayingOf(vocabulary, part);
  const isStart = isAll || isBeforeBut;
  const needed = REFUSAL.test(part) ? FAMOUS : says === "one thing" ? FAMOUS_AS_A_THING : says === "nothing known" && isStart ? 0 : says === "nothing known" || isStart ? WELL_KNOWN : FAMOUS;
  const whole = says === "one thing" && !isBeforeBut ? null : await findGame(sql, part, true);
  if (whole && whole.playerVotes >= needed) return { games: [whole], after: "", called: [part] };
  const [head] = splitOnce(part, AFTER_NAME);
  const both = head.split(MEETS);
  if (both.length > 1) {
    const games = (await Promise.all(both.map((name) => findGame(sql, name, true)))).flatMap((game) => (game && game.playerVotes >= WELL_KNOWN ? [game] : []));
    if (games.length === both.length) return { games, after: part.slice(head.length), called: both };
  }
  for (const name of new Set([head, splitOnce(head, IN_NAMES)[0]])) {
    if (isThing(vocabulary, name, part)) continue;
    const game = await findGame(sql, name, true);
    if (game && game.playerVotes >= FAMOUS) return { games: [game], after: part.slice(name.length), called: [name] };
  }
  return { games: [], after: part, called: [] };
}

/** "A forest" is a place, and "The Forest" a game. "Hatred of queer people" is one thing, and no game "Hatred". */
const isThing = (vocabulary: Vocabulary, name: string, part: string): boolean =>
  (sayingOf(vocabulary, name) === "one thing" && !/^the\s/i.test(name)) || (name.length < part.length && phraseAround(vocabulary, wordsOf(part), 0, wordsOf(name).length) !== null);

/** After "like" stands a game, or something that a game can have: "like chess", "he likes trains". */
export async function nameAfterLike(sql: Database, vocabulary: Vocabulary, named: string, isTaste: boolean): Promise<Named> {
  const [names] = splitOnce(named, AFTER_NAME);
  const [short] = splitOnce(names, IN_NAMES);
  for (const text of new Set([names, short, short.replace(BEFORE_NAME, "")])) {
    // "She loves Unpacking" is about the game, and "she loves unpacking" is about boxes.
    const games = await findNamed(sql, vocabulary, text, isTaste && !/^\p{Lu}\p{Ll}/u.test(text));
    if (games.length > 0) return { games, after: named.slice(named.indexOf(text) + text.length), called: [text] };
  }
  return { games: [], after: named, called: [] };
}

/** Well-known names anywhere in a text, when a word of theirs means nothing else, or "style" stands behind them: "something for mom, she only ever played Candy Crush". */
export async function namesInside(sql: Database, vocabulary: Vocabulary, text: string): Promise<Named> {
  const words = wordsOf(text);
  // In "switching between two worlds" no word is strange, and nobody means the game "Two Worlds".
  const strange = new Set(phrasesOf(vocabulary, words).filter((phrase) => typeof phrase === "string" && !saysNothing(phrase)));
  const isLikened = (end: number) => LIKE_THAT.has(words[end] ?? "") && !phraseAround(vocabulary, words, end, 1);
  const candidates: string[] = [];
  for (let length = Math.min(LONGEST_NAME, words.length); length > 0; length -= 1) {
    for (let from = 0; from + length <= words.length; from += 1) {
      const name = words.slice(from, from + length);
      if ((length > 1 || name[0]!.length >= SHORTEST_WORD) && (name.some((word) => strange.has(word)) || isLikened(from + length))) candidates.push(name.join(" "));
    }
  }
  const names = candidates.length > 0 ? await namesOfSome(sql, candidates) : new Set<string>();
  const [games, called]: [GameCard[], string[]] = [[], []];
  let rest = ` ${words.join(" ")} `;
  for (const name of candidates.filter((one) => names.has(one))) {
    const game = rest.includes(` ${name} `) ? await findGame(sql, name, true) : null;
    if (!game || game.playerVotes < votesNeeded(game, name, name.split(" ").some((word) => strange.has(word)))) continue;
    games.push(game);
    called.push(name);
    rest = rest.replace(` ${name} `, " ");
  }
  return { games, after: games.length > 0 ? rest : text, called };
}

function votesNeeded(game: GameCard, name: string, isStrange: boolean): number {
  if (!isStrange) return FAMOUS_AS_A_THING;
  if (name.includes(" ")) return REFUSAL.test(name) ? FAMOUS : KNOWN_BY_WORDS;
  const own = normalizeName(game.name);
  if (own === name) return FAMOUS_BY_ONE_WORD;
  return ` ${own} `.includes(` ${name} `) ? FAMOUS_BY_A_PART : Infinity;
}

/** One name, or several with "and" or "or" between them. Some names have an "and" of their own. */
async function findNamed(sql: Database, vocabulary: Vocabulary, names: string, isTaste: boolean): Promise<GameCard[]> {
  const find = async (name: string) => {
    const says = sayingOf(vocabulary, name);
    if (says === "something unknown" || says === "nothing known") return findGame(sql, name, false);
    if (says === "one thing" && isTaste) return null;
    const game = await findGame(sql, name, true);
    if (!game || game.playerVotes < WELL_KNOWN) return null;
    return says === "several things" || normalizeName(game.name) === nameIn(name) || game.playerVotes >= FAMOUS_BY_ONE_WORD ? game : null;
  };
  const whole = await find(names);
  if (whole) return [whole];
  const parts = names.split(/\s+(?:and|or|meets|&)\s+/i);
  if (parts.length === 1) return [];
  return (await Promise.all(parts.map(find))).flatMap((game) => game ?? []);
}

/**
 * The game that somebody means by a name. That is the one with exactly this
 * name, or the best known one of the series that is called so. When the name
 * has to be exact, nothing else counts. Otherwise it can be a part of a name or
 * have a slip in it.
 */
async function findGame(sql: Database, typed: string, exact: boolean): Promise<GameCard | null> {
  const name = nameIn(typed);
  if (name.length < 2 || (exact && !(await namesOfSome(sql, [name])).has(name))) return null;
  const { games } = await findGames(sql, readCatalogQuery(new URLSearchParams({ q: name })));
  const namesOf = (game: (typeof games)[number]) => [game.name, game.matchedName ?? game.name].map(normalizeName);
  const same = bestKnown(games.filter((game) => namesOf(game).includes(name)));
  // "Minecraft" is short for "Minecraft: Java Edition", and no other one of the series.
  const isShort = same !== null && normalizeName(same.name).startsWith(`${name} `);
  const ofSeries = isShort ? null : bestKnown(await inSeries(sql, games, name, same));
  const meant = ofSeries && ofSeries.playerVotes >= FAR_BETTER_KNOWN * (same?.playerVotes ?? 0) ? ofSeries : same;
  if (exact || (meant && meant.playerVotes >= WELL_KNOWN)) return meant ? cardOf(meant) : null;
  const slips = Math.floor(name.length / LETTERS_PER_SLIP);
  const best = bestKnown(games.filter((game) => namesOf(game).some((other) => ` ${other} `.includes(` ${name} `) || countSlips(name, other) <= slips)));
  return best ? cardOf(best) : null;
}

/** Those of these games that belong to a series of this name. "Zelda" and "GTA" are also the short names of one, if a game called so is in it. */
async function inSeries(sql: Database, games: CatalogResult[], name: string, same: CatalogResult | null): Promise<CatalogResult[]> {
  const series = await sql<{ game: number; name: string }[]>`
    select g.id as game, t.name from games g
    join terms t on (t.kind = 'series' and t.id = any(g.series_ids)) or (t.kind = 'franchise' and t.id = any(g.franchise_ids))
    where g.id = any(${games.map(({ id }) => id)}::int[])`;
  const full = same && normalizeName(same.name);
  const isCalled = (one: string) =>
    [name, full].includes(normalizeName(one)) || (` ${normalizeName(one)} `.includes(` ${name} `) && series.some((other) => other.game === same?.id && other.name === one));
  const members = new Set(series.filter((one) => isCalled(one.name)).map(({ game }) => game));
  return games.filter(({ id }) => members.has(id));
}

const nameIn = (typed: string): string => normalizeName(typed.replace(/\b(?:the game|games?)\b/gi, " "));

const bestKnown = (games: CatalogResult[]): CatalogResult | null => games.toSorted((a, b) => b.playerVotes - a.playerVotes)[0] ?? null;

const cardOf = ({ matchedName: _, ...game }: CatalogResult): GameCard => game;

export function splitOnce(text: string, by: RegExp): [before: string, after: string | null] {
  const match = by.exec(text);
  return match ? [text.slice(0, match.index), text.slice(match.index + match[0].length)] : [text, null];
}
