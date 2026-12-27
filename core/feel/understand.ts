import { knownWords } from "../catalog/known-words.ts";
import { type GameCard, knownBy } from "../catalog/search.ts";
import { isSpelledRight } from "../catalog/spelling.ts";
import type { Database } from "../db/client.ts";
import { type Among, findAmong } from "./among.ts";
import { addressesFor, findDuration } from "./durations.ts";
import { type Feel, readFeel } from "./memory.ts";
import { nameAfterLike, nameFirst, namesInside, splitOnce } from "./named-games.ts";
import type { GermanReader } from "./german.ts";
import { findPeople } from "./people.ts";
import { phraseAround, phrasesOf } from "./phrases.ts";
import { type Degree, MOST_START_GAMES, MOST_WISHES } from "./query.ts";
import { plainly } from "./sayings.ts";
import { type Meaning, saysNothing, type Vocabulary, wordsOf } from "./vocabulary.ts";
import { aspectAt, foundAs, type FoundAspect, vocabularyOf } from "./words.ts";

export type WishedFor = FoundAspect & { degree: Degree | null };

/** What a sentence such as "like Oxenfree, but with more puzzles and no fighting" asks for. */
export interface Understood {
  /** Games to start from. */
  like: GameCard[];
  /** The words that name some of these without saying that anything should be like them. */
  called: string[];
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
/** "Wie Portal" names a game that so many know, and "wie Winter" doesn't. */
const A_GAME = 2000;
/** Where one wish ends and the next begins. "Anything but" is a refusal. */
const BREAK = /[,;.!?\n]+|(?<!\b(?:anything|nothing|everything)\s+)\bbut\b|\b(?:although|though|while|plus|aber)\b|\s+(?=(?:i|he|she|we|they)\s+(?:also\s+|really\s+)?(?:loves?|likes?|enjoys?)\b)/i;
const LIKE = new RegExp(
  String.raw`(?<!-)\b(?:(?:the )?same (?:kind|sort|type|style) of (?:games?|things?) as|(?:the )?same as|similar to|reminds me of|(?:in the (?:style|vein|spirit)|along the lines) of|such as|as in|inspired by|fans? of` +
    String.raw`|(?:i|we|you|they|who|kids)(?: really| just| also| all| absolutely)? love|loves|loved|enjoy|enjoys|enjoyed|likes|liked|like|wie)\s+`,
  "i",
);
/** Who loves trains wants trains, and no game that is called so. */
const TASTE = /love|enjoy|like[sd]|fans?/i;
/** "I would like" asks for something, and names no game. */
const ASKING = /\b(?:id|i'd|we'd|(?:i|we|he|she|they) would|would)\s+(?:really\s+)?(?:like|love)\b/gi;
/** What stands before "like" when it is meant the other way round. */
const REFUSED = /\b(?:not|nothing|never|dont|don't|doesnt|doesn't|didnt|didn't|isnt|isn't)(?: really| anything| something)?\s*$/i;
const SWEARING = /\bas (?:hell|heck|fuck|shit)\b/gi;
/** What somebody says so of comes before everything else: "Portal, but longer". */
const BEFORE_BUT = /^\s*([^,;.!?\n]+?)\s*,?\s+(?<!\b(?:anything|nothing|everything)\s+)but\b/i;
/** "Aren't 80 hours long" refuses what it says next. */
const NOT_SO_LONG = /\b(?:not|arent|aren't|isnt|isn't|dont|don't|doesnt|doesn't|without|no|never)\b[\w\s']{0,20}$/i;
/** From so many minutes on, a game that must not take so long shouldn't be a long one at all. */
const LONG = 20 * 60;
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
  ...signs({ direction: "more", degree: null }, "more, with, for, just, only, not only, not just"),
  ...signs({ direction: "more", degree: "lots" }, "sehr, very, really, extremely, super, incredibly, insanely, totally, a lot of, lots of, lot of, tons of, loads of, plenty of, full of, much more, a lot more, lots more, far more, way more, so many, so much, tons, uber, hella, nothing but, all about, mostly, focus on, focused on, heavy on, packed with"),
  ...signs({ direction: "more", degree: "little" }, "a bit of, a bit, a bit more, a little, a little bit, a little bit of, a little more, slightly, slightly more, somewhat, a touch of, a dash of, a pinch of, a hint of, mildly, a few"),
  ...signs({ direction: "less", degree: null }, "less, fewer, little, not very, not much, not many, not really, not a lot of, without much, without many, without a lot of, no big, instead of, rather than, light on"),
  ...signs({ direction: "less", degree: "little" }, "a bit less, a little less, a little bit less, slightly less, slightly fewer, somewhat less, not too, not so, not as, not that, not overly, not too much, not too many, not so much, not so many, without too much, without too many, nothing too, nothing very"),
  ...signs({ direction: "less", degree: "lots" }, "hardly, hardly any, barely, barely any, almost no, next to no, very little, very few, much less, a lot less, far less, way less, lots less"),
  ...signs({ direction: "never", degree: null }, "no, zero, kein, keine, ohne, nicht, without, without any, never, dont, dont want, dont want any, dont like, doesnt like, wouldnt want, nothing, nothing with, nothing about, not with, not about, not for, not any, not another, not like, isnt for, isnt about, avoid, except, minus, isnt, none, hate, hates, cant stand, tired of, sick of, bored of, fed up with, enough of, had enough of, bored with, anything but, anything but another, everything but, not into, no longer, arent, dont need, dont have, doesnt have, doesnt need, has no, have no, lacks, lacking, free of, neither, nor, other than, apart from"),
  ...signs({ direction: "never", degree: null, isMild: true }, "not"),
]);
const SIGN_WORDS = new Set([...SIGNS.keys()].flatMap((sign) => sign.split(" ")));
const LONGEST_SIGN = 4;
/** What `understand` reads for a German text, or null when nothing in it is German. */
export async function inEnglish(sql: Database, text: string, german: GermanReader): Promise<string | null> {
  const feel = await readFeel(sql);
  const vocabulary = feel && vocabularyOf(feel);
  return vocabulary && german.inEnglish(text.slice(0, MOST_TEXT), { word: (word) => vocabulary.knows(word), game: async (name) => ((await knownBy(sql, name)).whole ?? 0) >= A_GAME });
}

/** Reads a whole sentence. Every part of it is a game to start from or a wish, and what isn't is named. In a translated one no word is misspelled English. */
export async function understand(sql: Database, text: string, { isTranslated = false } = {}): Promise<Understood> {
  const understood: Understood = { like: [], called: [], more: [], less: [], never: [], among: { play: null, platform: null, from: null, to: null }, left: [] };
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
  const read = async (wishes: string) => {
    const { games, after, called } = await namesInside(sql, vocabulary, wishes);
    understood.like.push(...games);
    understood.called.push(...called);
    readWishes(feel, after, (word) => isTranslated || isSpelledRight(known, word), add, understood.left);
  };

  rest = plainly(rest.replace(ASKING, " ").replace(SWEARING, " "), (words) => vocabulary.exactly(wordsOf(words)) !== null);
  ({ rest, ...understood.among } = findAmong(rest));
  const duration = findDuration(rest);
  if (duration) {
    const isRefused = NOT_SO_LONG.test(rest.slice(0, rest.indexOf(duration.words)));
    rest = rest.replace(duration.words, " , ");
    add(isRefused ? "never" : "more", aspectAt(feel, isRefused && duration.minutes >= LONG ? "any.long_game" : addressesFor(duration)[0]!));
  }
  for (const { address, words } of findPeople(rest)) {
    rest = rest.replace(words, " , ");
    add("more", aspectAt(feel, address));
  }
  const start = BEFORE_BUT.exec(rest)?.[1]?.trim();
  const parts = rest.split(BREAK).map((piece) => piece.trim()).filter(Boolean);
  for (const part of parts) {
    const [before, named] = isSaying(vocabulary, part) ? [part, null] : splitOnce(part, LIKE);
    if (named === null) {
      const { games, after, called } = await nameFirst(sql, vocabulary, part, parts.length === 1, part === start);
      understood.like.push(...games);
      if (part !== start) understood.called.push(...called);
      await read(after);
      continue;
    }
    const refusal = REFUSED.exec(before);
    if (refusal) {
      await read(`${before.slice(0, refusal.index)} without ${named}`);
      continue;
    }
    await read(before);
    const { games, after } = await nameAfterLike(sql, vocabulary, named, TASTE.test(LIKE.exec(part)?.[0] ?? ""));
    understood.like.push(...games);
    await read(after);
  }
  const like = [...new Map(understood.like.map((game) => [game.id, game])).values()];
  return { ...understood, like: like.slice(0, MOST_START_GAMES) };
}

/** "Looks like a painting" is a look, and no game called "A painting". */
function isSaying(vocabulary: Vocabulary, part: string): boolean {
  const words = wordsOf(part);
  const index = words.indexOf("like");
  return index >= 0 && phraseAround(vocabulary, words, index, 1) !== null;
}

type Add = (direction: Direction, aspect: FoundAspect | null, degree?: Degree | null) => void;

function readWishes(feel: Feel, text: string, isWord: (word: string) => boolean, add: Add, left: string[]): void {
  const vocabulary = vocabularyOf(feel);
  const typed = wordsOf(text);
  const words = typed.map((word) => (vocabulary.knows(word) || SIGN_WORDS.has(word) || isWord(word) ? word : (vocabulary.corrected(word) ?? word)));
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
      else if (!saysNothing(phrase)) unknown.push(typed[words.indexOf(phrase)] ?? phrase);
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
    const around = sign && phraseAround(vocabulary, words, index, length, from);
    // The list has "no fighting" too, and there "no" is still a refusal.
    if (sign) return around && (around.meaning.turn === "more" || around.start < index) ? null : { sign, length };
  }
  return null;
}

/** The four amounts the page can show, together with every restriction it heard. */
export function sentenceOf({ like, more, less, never, among }: Understood) {
  const wish = (amount: "more" | "lots" | "less" | "never") => ({ address, label }: FoundAspect) => ({ key: address, label: label.toLowerCase(), amount });
  return {
    like: like.map(({ id, name }) => ({ id, name })),
    wishes: [
      ...more.map((aspect) => wish(aspect.degree === "lots" ? "lots" : "more")(aspect)),
      ...less.map(wish("less")),
      ...never.map(wish("never")),
    ],
    among,
  };
}
