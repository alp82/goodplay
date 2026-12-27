import { normalizeName } from "../catalog/names.ts";
import { countSlips } from "../catalog/spelling.ts";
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
const said = linesOf(GERMAN_WORDS).flatMap(([english, german]) => german.map((one) => [one, /^zum /i.test(one) ? `, for ${english}` : english] as const));
const WORDS = new Map(said.toReversed().map(([one, english]) => [keyOf(one), english]));
/** As they are written, because "Söhne" are more than one "Sohn". */
const WRITTEN = new Map(said.toReversed().map(([one, english]) => [folded(one), english]));
const GRAMMAR = new Map(linesOf(GERMAN_GRAMMAR).flatMap(([english, german]) => german.map((said) => [folded(said), english] as const)));

/** German words that are English ones too. They alone make no sentence German. */
const ALSO_ENGLISH = new Set("in so fun hat will war die man was mal hi am an all bin art not null super mega total plus fast son game games of still red muse fallen strings magister dorfromantik toll ding halt hell also gut wen or titel echt fur wo storm band club".split(" "));

/** The second half of a word such as "Horrorspiel". */
const KINDS = new Map([["spiel", "game"], ["spiele", "games"], ["spielen", "games"], ["spiels", "game"], ["simulator", "simulator"], ["simulation", "simulator"], ["sim", "simulator"], ["zeit", "style"], ["stil", "style"], ["look", "style"]]);
const [SHORTEST_PART, SHORTEST_TYPO] = [4, 6];

const COUNTS: Record<string, string> = { zwei: "2", drei: "3", vier: "4", fünf: "5", sechs: "6", sieben: "7", acht: "8", neun: "9", zehn: "10", zwölf: "12", fünfzehn: "15", zwanzig: "20", dreißig: "30", fünfzig: "50", hundert: "100" };
const COUNT = String.raw`(?:\d+(?:[.,]\d+)?|${Object.keys(COUNTS).join("|")})`;
const TOGETHER: Record<string, number> = { zweit: 2, dritt: 3, viert: 4, fünft: 5, sechst: 6, siebt: 7, acht: 8 };
const TENS: Record<string, string> = { siebziger: "70", achtziger: "80", neunziger: "90", nuller: "00" };
const DECADE = String.raw`(?:((?:1[789]|20)?\d0)er|(${Object.keys(TENS).join("|")}))(?:n|[-\s]?jahren?)?`;
const YEAR = String.raw`(?:19[789]|20[0-4])\d`;
const rule = (pattern: string, says: string | ((...found: string[]) => string)) => [new RegExp(String.raw`(?<![\p{L}\d])(?:${pattern})(?!(?<=[\p{L}\d])[\p{L}\d])`, "giu"), says] as const;
const inTens = (tens = "", name = ""): string => `${tens || TENS[name.toLowerCase()] || ""}s`;

/** What single words can't say: numbers, times, ages, and what stands behind the thing that it is about. */
const RULES = [
  rule(String.raw`(?:nicht\s+)?(?:mehr\s+)?(?:so\s+(?:was|etwas)|ähnlich|genau\s?so)\s+wie`, "wie"),
  rule(String.raw`ähnlich\s+zu|im\s+sti(?:l|le)\s+von|in\s+der\s+art\s+von|à\s+la|a\s+la|erinnert\s+an|alternativen?\s+zu|fans?\s+von`, "wie"),
  rule(String.raw`([\p{L}\d]+)-(?:ähnlich|artig|mäßig|like)(?:e[snrm]?)?`, "wie $1 ,"),
  rule(String.raw`wie\s+(?:(?:im|in|bei|beim|auf)(?:\s+(?:der|dem|den))?(?:\s+alten?)?|(?:der|die|das|den|dem)\s+alten?)`, "wie"),
  rule(String.raw`weder\s+([^,.;]+?)\s+noch`, "ohne $1 , ohne"),
  rule(String.raw`(?<=^\s*|[,.;]\s*)(?:mit\s+)?([^,.;]+?)\s+(?:mag|will|möchte|brauche?|muss|soll|sollte|darf|gefällt|gefallen)\s+(?:(?:ich|wir|es|er|sie|mir|uns|da)\s+)*(?:nicht|nich)(?:\s+(?:sein|haben|vorkommen|dabei|drin))*`, "ohne $1"),
  rule(String.raw`(?<=^\s*|[,.;]\s*)([^,.;]+?)\s+(?:mag|liebe|mögen|gefällt|gefallen)\s+(?:ich|wir|mir|uns|ihm|ihr)`, "mag $1"),
  rule(String.raw`(?<=^\s*|[,.;]\s*)([^,.;]+?)\s+(?:langweil(?:t|en)|nerv(?:t|en))\s+(?:mich|uns)`, "ohne $1"),
  rule(String.raw`(?:ein(?:en|e)?|(?:m|d)ein(?:en|e)?|das|die|den)\s+(?:(?:kleine[sn]?|eigene[sn]?|altes?)\s+)*([\p{L}-]+)((?:\s+(?:am|im|auf)\s+(?:de[rm]\s+)?\p{L}+)?)\s+(?:führen?|führt|leiten?|leitet|betreiben?|managen?|aufbauen)`, "run a $1$2"),
  rule(String.raw`(ich|er|sie|wir|kinder)\s+(?:liebe|lieben)`, "$1 mag"),
  rule(String.raw`(${COUNT})(?:\s*-\s*|\s+)?jährige[rnsm]?`, (_, count = "") => `${numberOf(count)} years old`),
  rule(String.raw`(?:(?:ist|sind|wird|gerade)\s+)*(${COUNT})\s+jahren?\s+alt`, (_, count = "") => `${numberOf(count)} years old`),
  rule(String.raw`ab\s+(\d{1,2})(?:\s+jahren?)?(?!\s*(?:stunden|minuten|personen|spieler))`, "aged $1"),
  rule(String.raw`er\s+(?:ist|wird)\s+(?=${COUNT})`, "he is "),
  rule(String.raw`sie\s+(?:ist|wird)\s+(?=${COUNT})`, "she is "),
  rule(String.raw`(?:ist|wird)\s+(?=${COUNT}(?![\p{L}\d]))`, "is "),
  rule(String.raw`zu\s+(${Object.keys(TOGETHER).join("|")})`, (_, count = "") => `${TOGETHER[count.toLowerCase()]} people`),
  rule(String.raw`(?:für\s+)?(${COUNT})\s+(?:personen|leuten?|spielern?|mitspielern?)`, (_, count = "") => `${numberOf(count)} people`),
  rule(String.raw`für\s+(${Object.keys(COUNTS).join("|")})`, (_, count = "") => `for ${numberOf(count)}`),
  rule(String.raw`(?:eine[rn]?|ne)\s+halben?\s+stunde|halbstündige?`, "half an hour"),
  rule(String.raw`anderthalb|eineinhalb`, "1.5"),
  rule(String.raw`(?:ein|n)\s+paar\s+(?=stunden|minuten)`, "a few "),
  rule(String.raw`(?:unter|weniger\s+als|kürzer\s+als|höchstens|maximal|max|bis\s+zu|nicht\s+(?:mehr|länger)\s+als)\s+(${COUNT}|einer?)\s*(?=stunden?|minuten|h\b|std|min)`, (_, count = "") => `under ${numberOf(count)} `),
  rule(String.raw`(${COUNT}|eine[rn]?)\s*(stunden?|std|minuten?)`, (_, count = "", unit = "") => `${numberOf(count)} ${/^m/i.test(unit) ? "minutes" : "hours"}`),
  rule("stunden?", "hours"),
  rule("minuten?", "minutes"),
  rule(String.raw`(?<=(?:minutes|hours|hour)\s+)(?:am\s+stück|pro\s+(?:runde|sitzung|abend|tag)|runden)`, "sessions"),
  rule(String.raw`(?<=hours\s+)(?:durch|lang|dauert|dauern)`, "long"),
  rule(String.raw`(?:spielt|spielen)\s+in\s+den\s+${DECADE}|in\s+den\s+${DECADE}\s+(?:spielt|spielen)`, (_, a = "", b = "", c = "", d = "") => `set in the ${inTens(a || c, b || d)}`),
  rule(String.raw`(anfang|mitte|ende)\s+der\s+${DECADE}`, (_, part = "", tens = "", name = "") => `${{ anfang: "from the early", mitte: "from the mid" }[part.toLowerCase()] ?? "from the late"} ${inTens(tens, name)}`),
  rule(String.raw`(?:aus|von|in)\s+(?:den|der)\s+${DECADE}|der\s+${DECADE}`, (_, a = "", b = "", c = "", d = "") => `from the ${inTens(a || c, b || d)}`),
  rule(DECADE, (_, tens = "", name = "") => inTens(tens, name)),
  rule(String.raw`(?:von|zwischen|aus)\s+(${YEAR})\s*(?:bis|und|-|–)\s*(${YEAR})`, "from $1 to $2"),
  rule(String.raw`(?:seit|ab)\s+(?=${YEAR})`, "since "),
  rule(String.raw`nach\s+(?=${YEAR})`, "after "),
  rule(String.raw`vor\s+(?=${YEAR})`, "before "),
  rule(String.raw`bis\s+(?=${YEAR})`, "until "),
  rule(String.raw`(?:aus|von)\s+(?:dem\s+jahr\s+)?(?=${YEAR})`, "from "),
  rule(String.raw`(?:(?:aus|von)\s+)?diese[sm]\s+jahr`, "from this year"),
  rule(String.raw`(?:(?:aus|von)\s+(?:dem\s+)?)?letzte[snm]\s+jahr`, "from last year"),
  rule(String.raw`(?:(?:aus|von)\s+)?(?:den|der)\s+letzten\s+(${COUNT})\s+jahren?`, (_, count = "") => `from the last ${numberOf(count)} years`),
  rule(String.raw`(?:über(?:s|\s+das)|im)\s+internet`, "over the internet"),
  rule(String.raw`im\s+browser`, "in the browser"),
];

const numberOf = (count: string): string => COUNTS[count.toLowerCase()] ?? (/^ein/i.test(count) ? "1" : count.replace(",", "."));

/** From here on a game may be named, up to where the sentence goes on. */
const LIKE = /(?<![\p{L}\d])wie\s+(?!(?:früher|damals|viele?|lange?|kein\p{L}*|möglich)(?!\p{L}))/giu;
const NAME_ENDS = /\s*(?:[,;.!?\n]|\s(?:aber|nur|mit|ohne|für|auf|wo|worin|zum|weniger|mehr|statt|(?:in|bei|an)\s+de[mnr]|das\s+(?:man|ich)|und\s+(?:mehr|weniger|mit|ohne|kein\p{L}*|dazu|trotzdem|dabei)|spiele?|sein|ist)(?!\p{L})|$)/iu;
/** What stands for a name until everything else is translated. No keyboard has these. */
const [HELD, HELD_NAME] = [(index: number) => `\uE000${index}\uE001`, /\uE000(\d+)\uE001/g];

const typedIn = (text: string): Typed[] => [...text.matchAll(/([^\p{L}\p{N}\uE000\uE001]*)([\p{L}\p{N}\uE000\uE001]+)/gu)].map(([, before = "", word = ""]) => ({ text: word, before }));

/** `traits` are the German names of the traits, by what they are called, and `titles` what games are called in German. */
export function readGerman(traits: Iterable<{ address: string; name: string }>, titles: Pick<ReadonlySet<string>, "has">): GermanReader {
  const names = new Map<string, string>();
  for (const { address, name } of traits) {
    const key = keyOf(name);
    // "Mit Pferden" is the name of one trait, and somebody who says it means every game that has some.
    if (WORDS.has(keyOf(name.replace(/^mit /i, "")))) continue;
    if (key && !names.has(key)) names.set(key, wordForTrait(address));
  }
  const longest = Math.max(...[...WORDS.keys(), ...GRAMMAR.keys(), ...names.keys()].map((key) => key.split(" ").length));
  const spelled = [...WRITTEN.keys()].filter((word) => !word.includes(" ") && word.length >= SHORTEST_TYPO);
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
    const word = folded(typed[from]!.text);
    if (word.startsWith("\uE000") || knows.word(word)) return null;
    const together = inTwo(word, knows);
    if (together !== null) return { english: together, words: 1 };
    const isNear = (known: string, typed: string) => known[0] === typed[0] && Math.abs(known.length - typed.length) <= 1 && countSlips(known, typed) <= 1;
    const near = word.length < SHORTEST_TYPO ? undefined : (spelled.find((known) => isNear(known, word)) ?? spelled.find((known) => germanStem(known).length >= SHORTEST_TYPO && isNear(germanStem(known), germanStem(word))));
    return near === undefined ? null : { english: WRITTEN.get(near)!, words: 1, isGuess: true };
  };

  const isOnlyGerman = (word: string, knows: Knows) => !ALSO_ENGLISH.has(word) && (GRAMMAR.has(word) || !knows.word(word));

  /** Goes through the words, and says how many of them it knew and whether one of them is only a word in German. */
  const translated = (text: string, knows: Knows): { english: string; isAll: boolean; isGerman: boolean } => {
    const typed = typedIn(text);
    let [english, isAll, isGerman] = ["", true, false];
    for (let at = 0; at < typed.length; ) {
      const { before, text: word } = typed[at]!;
      const meant = meantFrom(typed, at, knows);
      if (!meant) isAll = false;
      else if (!isGerman && !meant.isGuess) isGerman = typed.slice(at, at + meant.words).some((one) => isOnlyGerman(folded(one.text), knows));
      english += (before || " ") + (meant?.english ?? word);
      at += meant?.words ?? 1;
    }
    return { english, isAll, isGerman };
  };

  /** The longest title of several words that stands here, so that nobody reads its words as wishes. */
  const holdTitles = (text: string, hold: (name: string) => string): string => {
    const typed = typedIn(text);
    let [held, at] = ["", 0];
    while (at < typed.length) {
      const most = Math.min(MOST_TITLE_WORDS, typed.length - at);
      const words = Array.from({ length: most - 1 }, (_, index) => most - index).find((count) => titles.has(normalizeName(typed.slice(at, at + count).map((one) => one.text).join(" "))));
      const said = typed.slice(at, at + (words ?? 1)).map((one, index) => (index === 0 ? "" : one.before) + one.text).join("");
      held += typed[at]!.before + (words ? hold(said) : said);
      at += words ?? 1;
    }
    return held + /[^\p{L}\p{N}]*$/u.exec(text)![0];
  };

  return {
    async inEnglish(text, knows) {
      const names: string[] = [];
      const hold = (name: string) => HELD(names.push(name) - 1);
      let rest = holdTitles(text.normalize("NFC"), hold);
      let [asked, at] = ["", 0];
      for (const [pattern, says] of RULES.slice(0, SAYS_LIKE)) rest = rest.replace(pattern, says as string);
      for (const like of rest.matchAll(LIKE)) {
        const from = like.index + like[0].length;
        if (from < at) continue;
        const name = rest.slice(from, from + NAME_ENDS.exec(rest.slice(from))!.index);
        const said = translated(name, knows);
        const isName = name.trim() !== "" && !name.includes("\uE000") && (!said.isAll || (await knows.game(normalizeName(name))));
        asked += `${rest.slice(at, like.index)}like ${isName ? hold(name.replace(/\s(?:und|oder)\s/gi, " and ")) : name}`;
        at = from + name.length;
      }
      asked += rest.slice(at);
      const ruled = RULES.slice(SAYS_LIKE).reduce((said, [pattern, says]) => said.replace(pattern, says as string), asked);
      const { english, isGerman } = translated(ruled, knows);
      if (!isGerman && ruled === text) return null;
      return english.replace(HELD_NAME, (_, index: string) => names[Number(index)]!).trim();
    },
  };
}

const MOST_TITLE_WORDS = 8;
/** So many of the rules only find other ways to say "like". */
const SAYS_LIKE = 4;
