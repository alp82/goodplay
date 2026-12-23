import { normalizeName } from "../catalog/names.ts";
import { readCatalogQuery } from "../catalog/query.ts";
import { knownWords } from "../catalog/known-words.ts";
import { type CatalogResult, findGames, type GameCard, isNameOfSome } from "../catalog/search.ts";
import { countSlips, isSpelledRight } from "../catalog/spelling.ts";
import type { Database } from "../db/client.ts";
import { type Among, findAmong } from "./among.ts";
import { addressesFor, findDuration } from "./durations.ts";
import { type Feel, readFeel } from "./memory.ts";
import { findPeople } from "./people.ts";
import { type Degree, MOST_START_GAMES, MOST_WISHES } from "./query.ts";
import { EMPTY_WORDS, type Meaning, saysNothing, type Vocabulary, wordsOf } from "./vocabulary.ts";
import { aspectAt, foundAs, type FoundAspect, vocabularyOf } from "./words.ts";

export type WishedFor = FoundAspect & { degree: Degree | null };

/** What a sentence such as "like Oxenfree, but with more puzzles and no fighting" asks for. */
export interface Understood {
  /** Games to start from. */
  like: GameCard[];
  /** The degree says how far to go: "very tense" is lots of it, and "a bit of puzzling" is a little. */
  more: WishedFor[];
  less: WishedFor[];
  never: FoundAspect[];
  /** Which games it means at all. */
  among: Among;
  /** The words that nothing fits, as they were typed. */
  left: string[];
}

const MOST_TEXT = 300;
/** Where one wish ends and the next begins. */
const BREAK = /[,;.!?\n]+|\b(?:but|although|though|while|plus)\b/i;
/** A name goes on until one of these. */
const AFTER_NAME = /\s+(?:with|without|only|just|except|minus|where|that|which|set in|if|when|made|instead of|rather than)\s+/i;
/** "Alone in the Dark" has one of these in its name, and "Tetris on the bus" hasn't. */
const IN_NAMES = /\s+(?:in|on|for|from|as|at|about)\s+/i;
const LIKE = new RegExp(
  String.raw`\b(?:(?:the )?same (?:kind|sort|type|style) of (?:games?|things?) as|(?:the )?same as|similar to|reminds me of|(?:in the (?:style|vein|spirit)|along the lines) of|such as|as in|inspired by|fans? of` +
    String.raw`|(?:i|we|you|they|who|kids)(?: really| just| also| all| absolutely)? love|loves|loved|enjoy|enjoys|enjoyed|likes|liked|like)\s+`,
  "i",
);
/** Who loves trains wants trains, and no game that is called so. */
const TASTE = /love|enjoy|like[sd]/i;
/** "I would like" asks for something, and names no game. */
const ASKING = /\b(?:id|i'd|we'd|(?:i|we|he|she|they) would|would)\s+(?:really\s+)?(?:like|love)\b/gi;
/** What stands before "like" when it is meant the other way round. */
const REFUSED = /\b(?:not|nothing|never|dont|don't|doesnt|doesn't|didnt|didn't|isnt|isn't)(?: really| anything| something)?\s*$/i;
const SWEARING = /\bas (?:hell|heck|fuck|shit)\b/gi;
/** Two games in one, without "like" before them. */
const MEETS = /\s+(?:meets|crossed with|mixed with)\s+/i;
type Direction = "more" | "less" | "never";
const OPPOSITE: Record<Direction, Direction> = { more: "less", less: "more", never: "more" };

/** What the small words before a wish say about it. */
interface Sign {
  direction: Direction;
  degree: Degree | null;
  /** "Not stressful" leaves a little of it, and "not in space" leaves nothing. */
  isMild?: boolean;
}

const signs = (sign: Sign, phrases: string) => phrases.split(", ").map((phrase) => [phrase, sign] as const);
const SIGNS: ReadonlyMap<string, Sign> = new Map([
  ...signs({ direction: "more", degree: null }, "more, with"),
  ...signs({ direction: "more", degree: "lots" }, "very, really, extremely, super, incredibly, insanely, totally, a lot of, lots of, lot of, tons of, loads of, plenty of, full of, much more, a lot more, lots more, far more, way more, all about, mostly, focus on, focused on, heavy on, packed with"),
  ...signs({ direction: "more", degree: "little" }, "a bit of, a bit, a bit more, a little, a little bit, a little bit of, a little more, slightly, slightly more, somewhat, a touch of, a dash of, a pinch of, a hint of, mildly, a few"),
  ...signs({ direction: "less", degree: null }, "less, fewer, little, not very, not much, not many, not really, not a lot of, without much, without many, without a lot of, no big, instead of, rather than, light on"),
  ...signs({ direction: "less", degree: "little" }, "a bit less, a little less, a little bit less, slightly less, slightly fewer, somewhat less, not too, not so, not as, not that, not overly, not too much, not too many, not so much, not so many, without too much, without too many, nothing too, nothing very"),
  ...signs({ direction: "less", degree: "lots" }, "hardly, hardly any, barely, barely any, almost no, next to no, very little, very few, much less, a lot less, far less, way less, lots less"),
  ...signs({ direction: "never", degree: null }, "no, without, without any, never, dont, dont want, dont want any, dont like, doesnt like, nothing, nothing with, nothing about, not with, not about, not for, not any, isnt for, isnt about, avoid, zero, except, minus, isnt, none, hate, hates, cant stand, tired of, sick of, anything but, other than, apart from"),
  ...signs({ direction: "never", degree: null, isMild: true }, "not"),
]);
const LONGEST_SIGN = 4;
const LONGEST_PHRASE = 5;
const ARTICLES = new Set(["a", "an", "the"]);
/** From so many votes on, a game is what people mean by its name. */
const WELL_KNOWN = 20;
/** And from so many on, it is so in the middle of a sentence that doesn't say it names one. */
const FAMOUS = 500;
/** "Zelda" is also the first one from 1986. The best known of the series is meant when it is so many times better known. */
const FAR_BETTER_KNOWN = 3;
/** A name may have one wrong letter in so many. */
const LETTERS_PER_SLIP = 5;

/** Reads a whole sentence. Every part of it is a game to start from or a wish, and what isn't is named. */
export async function understand(sql: Database, text: string): Promise<Understood> {
  const understood: Understood = { like: [], more: [], less: [], never: [], among: { platform: null, from: null, to: null }, left: [] };
  const feel = await readFeel(sql);
  let rest = text.slice(0, MOST_TEXT);
  if (!feel) return rest.trim() ? { ...understood, left: [rest.trim()] } : understood;
  const add: Add = (direction, aspect, degree = null) => {
    if (!aspect || understood[direction].length >= MOST_WISHES) return;
    if ([...understood.more, ...understood.less, ...understood.never].some(({ address }) => address === aspect.address)) return;
    if (direction === "never") understood.never.push(aspect);
    else understood[direction].push({ ...aspect, degree });
  };

  const vocabulary = vocabularyOf(feel);
  const known = await knownWords(sql);
  const read = (wishes: string) => readWishes(feel, wishes, (word) => isSpelledRight(known, word), add, understood.left);

  ({ rest, ...understood.among } = findAmong(rest.replace(ASKING, " ").replace(SWEARING, " ")));
  const duration = findDuration(rest);
  if (duration) {
    rest = rest.replace(duration.words, " , ");
    add("more", aspectAt(feel, addressesFor(duration)[0]!));
  }
  for (const { address, words } of findPeople(rest)) {
    rest = rest.replace(words, " , ");
    add("more", aspectAt(feel, address));
  }
  for (const part of rest.split(BREAK).map((piece) => piece.trim()).filter(Boolean)) {
    const [before, named] = splitOnce(part, LIKE);
    if (named === null) {
      const { games, after } = await nameFirst(sql, vocabulary, part);
      understood.like.push(...games);
      read(after);
      continue;
    }
    const refusal = REFUSED.exec(before);
    if (refusal) {
      read(`${before.slice(0, refusal.index)} without ${named}`);
      continue;
    }
    read(before);
    const { games, after } = await nameAfterLike(sql, vocabulary, named, TASTE.test(LIKE.exec(part)?.[0] ?? ""));
    understood.like.push(...games);
    read(after);
  }
  const like = [...new Map(understood.like.map((game) => [game.id, game])).values()];
  return { ...understood, like: like.slice(0, MOST_START_GAMES) };
}

/** The games that a piece of a sentence names, and the rest of it. */
interface Named {
  games: GameCard[];
  after: string;
}

/** "Oxenfree but scarier" names a game without saying so, and "Tetris where you work together" as well. */
async function nameFirst(sql: Database, vocabulary: Vocabulary, part: string): Promise<Named> {
  const nothing = { games: [], after: part };
  const says = sayingOf(vocabulary, part);
  const whole = says === "one thing" ? null : await findGame(sql, part, true);
  if (whole && (whole.playerVotes >= WELL_KNOWN || says === "nothing known")) return { games: [whole], after: "" };
  const [head] = splitOnce(part, AFTER_NAME);
  const both = head.split(MEETS);
  if (both.length > 1) {
    const games = (await Promise.all(both.map((name) => findGame(sql, name, true)))).flatMap((game) => (game && game.playerVotes >= WELL_KNOWN ? [game] : []));
    if (games.length === both.length) return { games, after: part.slice(head.length) };
  }
  for (const name of new Set([head, splitOnce(head, IN_NAMES)[0]])) {
    // "A forest" is a place, and "The Forest" a game.
    if (sayingOf(vocabulary, name) === "one thing" && !/^the\s/i.test(name)) continue;
    const game = await findGame(sql, name, true);
    if (game && game.playerVotes >= FAMOUS) return { games: [game], after: part.slice(name.length) };
  }
  return nothing;
}

/** After "like" stands a game, or something that a game can have: "like chess", "he likes trains". */
async function nameAfterLike(sql: Database, vocabulary: Vocabulary, named: string, isTaste: boolean): Promise<Named> {
  const [names] = splitOnce(named, AFTER_NAME);
  for (const text of new Set([names, splitOnce(names, IN_NAMES)[0]])) {
    const games = await findNamed(sql, vocabulary, text, isTaste);
    if (games.length > 0) return { games, after: named.slice(text.length) };
  }
  return { games: [], after: named };
}

/** What words say without a game that is called so. */
function sayingOf(vocabulary: Vocabulary, text: string): "one thing" | "several things" | "something unknown" | "nothing known" {
  const phrases = phrasesOf(vocabulary, wordsOf(text)).filter((phrase) => typeof phrase !== "string" || !saysNothing(phrase));
  const known = phrases.filter((phrase) => typeof phrase !== "string").length;
  if (known === phrases.length) return known > 1 ? "several things" : "one thing";
  return known > 0 ? "something unknown" : "nothing known";
}

type Add = (direction: Direction, aspect: FoundAspect | null, degree?: Degree | null) => void;

function readWishes(feel: Feel, text: string, isWord: (word: string) => boolean, add: Add, left: string[]): void {
  const vocabulary = vocabularyOf(feel);
  const words = wordsOf(text);
  const unknown: string[] = [];
  let sign: Sign = { direction: "more", degree: null };
  let from = 0;
  const wish = (meaning: Meaning) => {
    const direction = sign.isMild && meaning.aspect.kind === "score" ? "less" : sign.direction;
    add(meaning.turn === "less" ? OPPOSITE[direction] : direction, foundAs(feel, meaning), sign.degree);
    // "Very tense, scary fights" are very tense. How scary they are, it doesn't say.
    sign = { ...sign, degree: null };
  };
  const readUntil = (end: number) => {
    const phrases = phrasesOf(vocabulary, words.slice(from, end));
    for (const phrase of phrases.filter((one, index) => !isDescribed(one, phrases[index - 1]))) {
      if (typeof phrase !== "string") wish(phrase);
      else if (!saysNothing(phrase)) {
        // A word that names of games are full of isn't a slip of the finger. Then nothing here fits it.
        const guess = isWord(phrase) ? null : vocabulary.misspelled(phrase);
        if (guess) wish(guess);
        else unknown.push(phrase);
      }
    }
  };
  for (let index = 0; index < words.length; ) {
    const found = signAt(vocabulary, words, from, index);
    if (!found) {
      index += 1;
      continue;
    }
    readUntil(index);
    sign = found.sign;
    index += found.length;
    from = index;
  }
  readUntil(words.length);
  if (unknown.length > 0) left.push(unknown.join(" "));
}

/** "Funny characters" says what they are like, and not that the story lives from them. */
const isDescribed = (phrase: Meaning | string, before: Meaning | string | undefined): boolean =>
  typeof before === "object" && typeof phrase === "object" && phrase.aspect.address === "story.characters";

/** The longest sign that starts here. "No real end" and "one more go" have none, because these are things that a game can have. */
function signAt(vocabulary: Vocabulary, words: string[], from: number, index: number): { sign: Sign; length: number } | null {
  for (let length = Math.min(LONGEST_SIGN, words.length - index); length > 0; length -= 1) {
    const sign = SIGNS.get(words.slice(index, index + length).join(" "));
    if (sign) return isInPhrase(vocabulary, words, from, index, length) ? null : { sign, length };
  }
  return null;
}

/** Whether these words are only a part of something longer that the list knows. */
function isInPhrase(vocabulary: Vocabulary, words: string[], from: number, index: number, length: number): boolean {
  for (let start = Math.max(from, index + length - LONGEST_PHRASE); start <= index; start += 1) {
    for (let end = index + length; end <= Math.min(words.length, start + LONGEST_PHRASE); end += 1) {
      const meaning = end - start > length ? vocabulary.exactly(words.slice(start, end)) : null;
      // The list has "no fighting" too, and there "no" is still a refusal.
      if (meaning && (meaning.turn === "more" || start < index)) return true;
    }
  }
  return false;
}

/**
 * Cuts words into phrases that mean something, and single words that don't.
 * Long phrases win: "short story-driven" is short and story-driven, and not a
 * short story with something driven.
 */
function phrasesOf(vocabulary: Vocabulary, words: string[]): (Meaning | string)[] {
  // From each word on, the best way to the end.
  const best: { score: number; phrases: (Meaning | string)[] }[] = [];
  best[words.length] = { score: 0, phrases: [] };
  for (let from = words.length - 1; from >= 0; from -= 1) {
    const rest = best[from + 1]!;
    let own = { score: rest.score, phrases: [words[from]!, ...rest.phrases] as (Meaning | string)[] };
    for (let length = 1; length <= Math.min(LONGEST_PHRASE, words.length - from); length += 1) {
      const phrase = words.slice(from, from + length);
      // "A school" says no more than "school".
      const score = phrase.filter((word) => !ARTICLES.has(word)).length ** 2 + best[from + length]!.score;
      if (score <= own.score || (length === 1 && EMPTY_WORDS.has(phrase[0]!))) continue;
      const meaning = vocabulary.exactly(phrase);
      if (meaning) own = { score, phrases: [meaning, ...best[from + length]!.phrases] };
    }
    best[from] = own;
  }
  return best[0]!.phrases;
}

/** One name, or several with "and" or "or" between them. Some names have an "and" of their own. */
async function findNamed(sql: Database, vocabulary: Vocabulary, names: string, isTaste: boolean): Promise<GameCard[]> {
  const find = async (name: string) => {
    const says = sayingOf(vocabulary, name);
    if (says === "something unknown" || says === "nothing known") return findGame(sql, name, false);
    if (says === "one thing" && isTaste) return null;
    const game = await findGame(sql, name, true);
    return game && game.playerVotes >= WELL_KNOWN && (says === "several things" || normalizeName(game.name) === nameIn(name)) ? game : null;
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
  if (name.length < 2 || (exact && !(await isNameOfSome(sql, name)))) return null;
  const { games } = await findGames(sql, readCatalogQuery(new URLSearchParams({ q: name })));
  const namesOf = (game: (typeof games)[number]) => [game.name, game.matchedName ?? game.name].map(normalizeName);
  const same = bestKnown(games.filter((game) => namesOf(game).includes(name)));
  const ofSeries = bestKnown(await inSeries(sql, games, name, same));
  const meant = ofSeries && ofSeries.playerVotes >= FAR_BETTER_KNOWN * (same?.playerVotes ?? 0) ? ofSeries : same;
  if (exact || (meant && meant.playerVotes >= WELL_KNOWN)) return meant ? cardOf(meant) : null;
  const slips = Math.floor(name.length / LETTERS_PER_SLIP);
  const best = bestKnown(games.filter((game) => namesOf(game).some((other) => ` ${other} `.includes(` ${name} `) || countSlips(name, other) <= slips)));
  return best ? cardOf(best) : null;
}

/** Those of these games that belong to a series of this name. "Zelda" is also the short name of one, if a game called so is in it. */
async function inSeries(sql: Database, games: CatalogResult[], name: string, same: CatalogResult | null): Promise<CatalogResult[]> {
  const series = await sql<{ game: number; name: string }[]>`
    select g.id as game, t.name from games g
    join terms t on (t.kind = 'series' and t.id = any(g.series_ids)) or (t.kind = 'franchise' and t.id = any(g.franchise_ids))
    where g.id = any(${games.map(({ id }) => id)}::int[])`;
  const isCalled = (one: string) => normalizeName(one) === name || (` ${normalizeName(one)} `.includes(` ${name} `) && series.some((other) => other.game === same?.id && other.name === one));
  const members = new Set(series.filter((one) => isCalled(one.name)).map(({ game }) => game));
  return games.filter(({ id }) => members.has(id));
}

const nameIn = (typed: string): string => normalizeName(typed.replace(/\b(?:the game|games?)\b/gi, " "));

const bestKnown = (games: CatalogResult[]): CatalogResult | null => games.toSorted((a, b) => b.playerVotes - a.playerVotes)[0] ?? null;

const cardOf = ({ matchedName: _, ...game }: CatalogResult): GameCard => game;

function splitOnce(text: string, by: RegExp): [before: string, after: string | null] {
  const match = by.exec(text);
  return match ? [text.slice(0, match.index), text.slice(match.index + match[0].length)] : [text, null];
}
