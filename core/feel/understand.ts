import { normalizeName } from "../catalog/names.ts";
import { readCatalogQuery } from "../catalog/query.ts";
import { type CatalogResult, findGames, type GameCard } from "../catalog/search.ts";
import { countSlips } from "../catalog/spelling.ts";
import type { Database } from "../db/client.ts";
import { addressesFor, findDuration } from "./durations.ts";
import { type Feel, readFeel } from "./memory.ts";
import { MOST_START_GAMES, MOST_WISHES } from "./query.ts";
import { EMPTY_WORDS, type Meaning, type Vocabulary, wordsOf } from "./vocabulary.ts";
import { aspectAt, foundAs, type FoundAspect, vocabularyOf } from "./words.ts";

/** What a sentence such as "like Oxenfree, but with more puzzles and no fighting" asks for. */
export interface Understood {
  /** Games to start from. */
  like: GameCard[];
  more: FoundAspect[];
  less: FoundAspect[];
  never: FoundAspect[];
  /** The words that nothing fits, as they were typed. */
  left: string[];
}

const MOST_TEXT = 300;
/** Where one wish ends and the next begins. */
const BREAK = /[,;.!?\n]+|\b(?:but|although|though|while|plus)\b/i;
/** After "like", a name goes on until one of these. */
const AFTER_NAME = /\s+(?:with|without|only|just|except|minus|where|that|which|set in)\s+/i;
const LIKE = /\b(?:like|similar to|reminds me of|in the style of|such as|as in)\s+/i;
const NEVER = new Set(["no", "without", "never", "dont", "nothing", "avoid", "zero", "except", "minus", "isnt", "none", "hate"]);
const LESS = new Set(["less", "fewer", "little", "hardly", "barely"]);
/** "Not too hard" and "not so sad" leave some of it. */
const SOFTENS = new Set(["too", "so", "very", "much", "many", "as", "overly", "really", "that"]);
const LONGEST_PHRASE = 5;
/** From so many votes on, a game is what people mean by its name. */
const WELL_KNOWN = 20;
/** A name may have one wrong letter in so many. */
const LETTERS_PER_SLIP = 5;
/** A guess at a misspelled word has to be this good to count as a wish. */
const SURE_ENOUGH = 0.6;

type Direction = "more" | "less" | "never";
const OPPOSITE: Record<Direction, Direction> = { more: "less", less: "more", never: "more" };

/** Reads a whole sentence. Every part of it is a game to start from or a wish, and what isn't is named. */
export async function understand(sql: Database, text: string): Promise<Understood> {
  const understood: Understood = { like: [], more: [], less: [], never: [], left: [] };
  const feel = await readFeel(sql);
  let rest = text.slice(0, MOST_TEXT);
  if (!feel) return rest.trim() ? { ...understood, left: [rest.trim()] } : understood;
  const add = (direction: Direction, aspect: FoundAspect | null) => {
    if (!aspect || understood[direction].length >= MOST_WISHES) return;
    if ([...understood.more, ...understood.less, ...understood.never].some(({ address }) => address === aspect.address)) return;
    understood[direction].push(aspect);
  };

  const duration = findDuration(rest);
  if (duration) {
    rest = rest.replace(duration.words, " , ");
    add("more", aspectAt(feel, addressesFor(duration)[0]!));
  }
  for (const part of rest.split(BREAK).map((piece) => piece.trim()).filter(Boolean)) {
    const [before, named] = splitOnce(part, LIKE);
    if (named === null) {
      // "Oxenfree but scarier" names a game without saying so. A single word or phrase that means something is no game.
      const phrases = phrasesOf(vocabularyOf(feel), wordsOf(part)).filter((phrase) => typeof phrase !== "string" || !EMPTY_WORDS.has(phrase));
      const isClear = phrases.length === 0 || (phrases.length === 1 && typeof phrases[0] !== "string");
      const found = isClear ? null : await findGame(sql, part, true);
      const game = found && (found.playerVotes >= WELL_KNOWN || phrases.every((phrase) => typeof phrase === "string")) ? found : null;
      if (game) understood.like.push(game);
      else readWishes(feel, part, add, understood.left);
      continue;
    }
    readWishes(feel, before, add, understood.left);
    const [names, after] = splitOnce(named, AFTER_NAME);
    const games = await findNamed(sql, names);
    understood.like.push(...games);
    if (games.length === 0) readWishes(feel, names, add, understood.left);
    if (after !== null) readWishes(feel, named.slice(names.length), add, understood.left);
  }
  const like = [...new Map(understood.like.map((game) => [game.id, game])).values()];
  return { ...understood, like: like.slice(0, MOST_START_GAMES) };
}

function readWishes(feel: Feel, text: string, add: (direction: Direction, aspect: FoundAspect) => void, left: string[]): void {
  const vocabulary = vocabularyOf(feel);
  const words = wordsOf(text);
  const unknown: string[] = [];
  let direction: Direction = "more";
  let isMild = false;
  let from = 0;
  const wish = (meaning: Meaning) => {
    // "Not stressful" leaves a little of it. "Not in space" leaves nothing.
    const wanted = direction === "never" && isMild && meaning.aspect.kind === "score" ? "less" : direction;
    add(meaning.turn === "less" ? OPPOSITE[wanted] : wanted, foundAs(feel, meaning));
  };
  const readUntil = (end: number) => {
    for (const phrase of phrasesOf(vocabulary, words.slice(from, end))) {
      if (typeof phrase !== "string") wish(phrase);
      else if (!EMPTY_WORDS.has(phrase)) {
        const [guess] = phrase.length > 3 ? vocabulary.find(phrase, 1, { complete: true }) : [];
        if (guess && guess.quality >= SURE_ENOUGH) wish(guess);
        else unknown.push(phrase);
      }
    }
  };
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]!;
    const next = NEVER.has(word) || word === "not" ? "never" : LESS.has(word) ? "less" : word === "more" || word === "with" ? "more" : null;
    if (next === null) continue;
    readUntil(index);
    const isSoftened = word === "not" && SOFTENS.has(words[index + 1] ?? "");
    direction = isSoftened ? "less" : next;
    isMild = word === "not";
    if (isSoftened) index += 1;
    from = index + 1;
  }
  readUntil(words.length);
  if (unknown.length > 0) left.push(unknown.join(" "));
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
      const score = length ** 2 + best[from + length]!.score;
      if (score <= own.score || phrase.every((word) => EMPTY_WORDS.has(word))) continue;
      const meaning = vocabulary.exactly(phrase);
      if (meaning) own = { score, phrases: [meaning, ...best[from + length]!.phrases] };
    }
    best[from] = own;
  }
  return best[0]!.phrases;
}

/** One name, or several with "and" or "or" between them. Some names have an "and" of their own. */
async function findNamed(sql: Database, names: string): Promise<GameCard[]> {
  const whole = await findGame(sql, names, false);
  if (whole) return [whole];
  const parts = names.split(/\s+(?:and|or|meets|&)\s+/i);
  if (parts.length === 1) return [];
  return (await Promise.all(parts.map((part) => findGame(sql, part, false)))).flatMap((game) => game ?? []);
}

/**
 * The game that somebody means by a name. That is the one with exactly this
 * name, unless hardly anybody knows it: "Zelda" is one of the famous ones.
 * When the name has to be exact, nothing else counts.
 */
async function findGame(sql: Database, typed: string, exact: boolean): Promise<GameCard | null> {
  const name = normalizeName(typed.replace(/\b(?:the game|games?)\b/gi, " "));
  if (name.length < 2) return null;
  const { games } = await findGames(sql, readCatalogQuery(new URLSearchParams({ q: name })));
  const namesOf = (game: (typeof games)[number]) => [game.name, game.matchedName ?? game.name].map(normalizeName);
  const same = games.find((game) => namesOf(game).includes(name));
  if (exact || (same && same.playerVotes >= WELL_KNOWN)) return same ? cardOf(same) : null;
  const slips = Math.floor(name.length / LETTERS_PER_SLIP);
  const close = games.filter((game) => namesOf(game).some((other) => ` ${other} `.includes(` ${name} `) || countSlips(name, other) <= slips));
  const best = close.toSorted((a, b) => b.playerVotes - a.playerVotes)[0];
  return best ? cardOf(best) : null;
}

const cardOf = ({ matchedName: _, ...game }: CatalogResult): GameCard => game;

function splitOnce(text: string, by: RegExp): [before: string, after: string | null] {
  const match = by.exec(text);
  return match ? [text.slice(0, match.index), text.slice(match.index + match[0].length)] : [text, null];
}
