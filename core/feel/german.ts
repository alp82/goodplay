import { normalizeName } from "../catalog/names.ts";
import { countSlips } from "../catalog/spelling.ts";
import { RULES, SAYS_LIKE } from "./german-rules.ts";
import { GERMAN_GRAMMAR, GERMAN_WORDS } from "./german-words.ts";
import { wordForTrait } from "./vocabulary.ts";

/**
 * Reads German sentences for a search that knows English ones. It says each
 * wish with the words that the search understands, and leaves what it doesn't
 * know as it was typed: that can be the name of a game.
 */
export interface GermanReader {
  /** The same in English, or null when nothing in it is German. */
  inEnglish(text: string, knows: Knows): Promise<string | null>;
}

/** What only the search can say about words. */
interface Knows {
  /** An English word that means something. */
  word: (word: string) => boolean;
  /** The name of a game that people know, as `normalizeName` writes it. */
  game: (name: string) => Promise<boolean>;
}

interface Meant {
  english: string;
  words: number;
  /** It is misspelled, or it is no German word at all. */
  isGuess?: boolean;
}

/** One word of a text, and what stands between it and the one before. */
interface Typed {
  text: string;
  before: string;
}

/** Whoever has no ä on their keys types "ae". Both become the same here. */
const folded = (text: string): string => normalizeName(text.toLowerCase().replace(/ß/g, "ss").replace(/ä|ae/g, "a").replace(/ö|oe/g, "o").replace(/ü|(?<![eq])ue/g, "u"));

/** Cuts endings, so that "gemütliches" is "gemütlich" and "Drachen" are a "Drache". It needn't be a word, only the same for both. */
export function germanStem(word: string): string {
  let stem = word;
  for (let turn = 0; turn < 2; turn += 1) {
    const cut = stem.replace(/(?<=.{4})(?:ern|em|er|es)$|(?<=.{3})(?:en|e)$|(?<=.{3}[^s])[ns]$/, "");
    if (cut === stem) return stem;
    stem = cut;
  }
  return stem;
}

const keyOf = (text: string): string => folded(text).split(" ").map(germanStem).join(" ");
const linesOf = (list: string): [english: string, german: string[]][] =>
  list.trim().split("\n").map((line) => [line.slice(0, line.indexOf(": ")), line.slice(line.indexOf(": ") + 2).split(", ")]);

/** "Zum Bauen" begins a wish of its own, also behind "ohne Angst". */
const MEANINGS = linesOf(GERMAN_WORDS).flatMap(([english, german]) => german.map((one) => [one, /^zum /i.test(one) ? `, for ${english}` : english] as const));
const WORDS = new Map(MEANINGS.toReversed().map(([one, english]) => [keyOf(one), english]));
/** As they are written, because "Söhne" are more than one "Sohn". */
const WRITTEN = new Map(MEANINGS.toReversed().map(([one, english]) => [folded(one), english]));
const GRAMMAR = new Map(linesOf(GERMAN_GRAMMAR).flatMap(([english, german]) => german.map((one) => [folded(one), english] as const)));

/** German words that are English ones too. They alone make no sentence German. */
const ALSO_ENGLISH = new Set("in so fun hat will war die man was mal hi am an all bin art not null super mega total plus fast son game games of still red muse fallen strings magister dorfromantik toll ding halt hell also gut wen or titel echt fur wo storm band club".split(" "));

/** The second half of a word such as "Horrorspiel". */
const KINDS = new Map([["spiel", "game"], ["spiele", "games"], ["spielen", "games"], ["spiels", "game"], ["simulator", "simulator"], ["simulation", "simulator"], ["sim", "simulator"], ["zeit", "style"], ["stil", "style"], ["look", "style"]]);
const [SHORTEST_PART, SHORTEST_TYPO] = [4, 6];

/** From here on a game may be named, up to where the sentence goes on. */
const LIKE = /(?<![\p{L}\d])wie\s+(?!(?:früher|damals|viele?|lange?|kein\p{L}*|möglich)(?!\p{L}))/giu;
const NAME_ENDS = /\s*(?:[,;.!?\n]|\s(?:aber|nur|mit|ohne|für|auf|wo|worin|zum|weniger|mehr|statt|(?:in|bei|an)\s+de[mnr]|das\s+(?:man|ich)|und\s+(?:mehr|weniger|mit|ohne|kein\p{L}*|dazu|trotzdem|dabei)|spiele?|sein|ist)(?!\p{L})|$)/iu;
/** What stands for a name until everything else is translated. No keyboard has these. */
const [HELD, HELD_NAME] = [(index: number) => `\uE000${index}\uE001`, /\uE000(\d+)\uE001/g];

const typedIn = (text: string): Typed[] => [...text.matchAll(/([^\p{L}\p{N}\uE000\uE001]*)([\p{L}\p{N}\uE000\uE001]+)/gu)].map(([, before = "", word = ""]) => ({ text: word, before }));

const SPELLED = [...WRITTEN].filter(([word]) => !word.includes(" ") && word.length >= SHORTEST_TYPO).map(([word, english]) => ({ word, stem: germanStem(word), english }));
const isNear = (known: string, word: string) => known[0] === word[0] && Math.abs(known.length - word.length) <= 1 && countSlips(known, word) <= 1;
/** What a word with one slip in it means. */
function misspelled(word: string): string | undefined {
  if (word.length < SHORTEST_TYPO) return undefined;
  const stem = germanStem(word);
  return (SPELLED.find((known) => isNear(known.word, word)) ?? SPELLED.find((known) => known.stem.length >= SHORTEST_TYPO && isNear(known.stem, stem)))?.english;
}

const MOST_TITLE_WORDS = 8;

type Titles = Pick<ReadonlySet<string>, "has">;
/** The longest title of several words that stands here, so that nobody reads its words as wishes. */
function holdTitles(text: string, titles: Titles, hold: (name: string) => string): string {
  const typed = typedIn(text);
  let [held, at] = ["", 0];
  for (let next = typed[at]; next; next = typed[at]) {
    const most = Math.min(MOST_TITLE_WORDS, typed.length - at);
    const words = Array.from({ length: most - 1 }, (_, index) => most - index).find((count) => titles.has(normalizeName(typed.slice(at, at + count).map((one) => one.text).join(" "))));
    const said = typed.slice(at, at + (words ?? 1)).map((one, index) => (index === 0 ? "" : one.before) + one.text).join("");
    held += next.before + (words ? hold(said) : said);
    at += words ?? 1;
  }
  return held + (/[^\p{L}\p{N}]*$/u.exec(text)?.[0] ?? "");
}

/** `traits` are the German names of the traits, by what they are called, and `titles` what games are called in German. */
export function readGerman(traits: Iterable<{ address: string; name: string }>, titles: Titles): GermanReader {
  const names = new Map<string, string>();
  for (const { address, name } of traits) {
    const key = keyOf(name);
    // "Mit Pferden" is the name of one trait, and somebody who says it means every game that has some.
    if (WORDS.has(keyOf(name.replace(/^mit /i, "")))) continue;
    if (key && !names.has(key)) names.set(key, wordForTrait(address));
  }
  const longest = Math.max(...[...WORDS.keys(), ...GRAMMAR.keys(), ...names.keys()].map((key) => key.split(" ").length));
  const meaning = (key: string) => WORDS.get(key) ?? names.get(key);

  /** "Weltraumhandel" is trade in space. */
  const inTwo = (word: string, knows: Knows): string | null => {
    for (let at = word.length - 3; at >= 3; at -= 1) {
      const [left, right] = [word.slice(0, at), word.slice(at)];
      const kind = KINDS.get(right);
      const last = kind ?? (right.length >= SHORTEST_PART ? meaning(germanStem(right)) : undefined);
      if (last === undefined) continue;
      const bare = left.replace(/(?<=.{3})(?:s|en|n)$/, "");
      const first = [left, bare].map((part) => (part.length >= SHORTEST_PART ? meaning(germanStem(part)) : undefined) ?? (kind && knows.word(part) ? part : undefined)).find(Boolean);
      if (first) return `${first} ${last}`;
    }
    return null;
  };

  const meantFrom = (typed: Typed[], from: number, knows: Knows): Meant | null => {
    for (let words = Math.min(longest, typed.length - from); words > 0; words -= 1) {
      const said = typed.slice(from, from + words);
      if (said.some(({ text, before }, index) => text.startsWith("\uE000") || (index > 0 && /[,;.!?\n]/.test(before)))) continue;
      const text = said.map((one) => one.text).join(" ");
      const english = GRAMMAR.get(folded(text)) ?? WRITTEN.get(folded(text)) ?? meaning(keyOf(text));
      if (english !== undefined) return { english, words };
    }
    const word = folded(typed[from]?.text ?? "");
    if (word.startsWith("\uE000") || knows.word(word)) return null;
    const together = inTwo(word, knows);
    if (together !== null) return { english: together, words: 1 };
    const near = misspelled(word);
    return near === undefined ? null : { english: near, words: 1, isGuess: true };
  };

  const isOnlyGerman = (word: string, knows: Knows) => !ALSO_ENGLISH.has(word) && (GRAMMAR.has(word) || !knows.word(word));

  /** Goes through the words, and says how many of them it knew and whether one of them is only a word in German. */
  const translated = (text: string, knows: Knows): { english: string; isAll: boolean; isGerman: boolean } => {
    const typed = typedIn(text);
    let [english, isAll, isGerman] = ["", true, false];
    let at = 0;
    for (let next = typed[at]; next; next = typed[at]) {
      const { before, text: word } = next;
      const meant = meantFrom(typed, at, knows);
      if (!meant) isAll = false;
      else if (!isGerman && !meant.isGuess) isGerman = typed.slice(at, at + meant.words).some((one) => isOnlyGerman(folded(one.text), knows));
      english += (before || " ") + (meant?.english ?? word);
      at += meant?.words ?? 1;
    }
    return { english, isAll, isGerman };
  };

  return {
    async inEnglish(text, knows) {
      const kept: string[] = [];
      const hold = (name: string) => HELD(kept.push(name) - 1);
      let rest = holdTitles(text.normalize("NFC"), titles, hold);
      let [asked, at] = ["", 0];
      for (const [pattern, says] of RULES.slice(0, SAYS_LIKE)) rest = rest.replace(pattern, says as string);
      for (const like of rest.matchAll(LIKE)) {
        const from = like.index + like[0].length;
        if (from < at) continue;
        const name = rest.slice(from, from + (NAME_ENDS.exec(rest.slice(from))?.index ?? 0));
        const said = translated(name, knows);
        const isName = name.trim() !== "" && !name.includes("\uE000") && (!said.isAll || (await knows.game(normalizeName(name))));
        asked += `${rest.slice(at, like.index)}like ${isName ? hold(name.replace(/\s(?:und|oder)\s/gi, " and ")) : name}`;
        at = from + name.length;
      }
      asked += rest.slice(at);
      const ruled = RULES.slice(SAYS_LIKE).reduce((said, [pattern, says]) => said.replace(pattern, says as string), asked);
      const { english, isGerman } = translated(ruled, knows);
      if (!isGerman && ruled === text) return null;
      return english.replace(HELD_NAME, (_, index: string) => kept[Number(index)] ?? "").trim();
    },
  };
}

