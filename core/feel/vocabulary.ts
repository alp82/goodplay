import { normalizeName } from "../catalog/names.ts";
import { countSlips } from "../catalog/spelling.ts";
import type { Aspect } from "./aspects.ts";
import { OTHER_WORDS } from "./other-words.ts";

/** An aspect that a text can mean. */
export interface Meaning {
  aspect: Aspect;
  /** The higher the better. 1 is the label itself. */
  quality: number;
  /** Less for a word that means the opposite, such as "easy" for difficulty. */
  turn: "more" | "less";
  /** The word that led to it when the label doesn't show why. */
  matched: string | null;
}

interface Entry {
  aspect: number;
  phrase: string;
  stems: string[];
  strength: number;
  turn: "more" | "less";
  isLabel: boolean;
}

/** What an entry is worth, by where it comes from. A key was never meant to be read, so another word for something else beats it. */
const STRENGTH = { label: 1, word: 0.95, key: 0.93, opposite: 0.9, withContext: 0.8, part: 0.7, means: 0.35 };
/** Of two that fit equally well, a score says more than one choice among many. */
const FAVOR: Record<Aspect["kind"], number> = { score: 0.08, flag: 0.04, choice: 0 };
const BLEND_FAVOR = 0.12;
const PREFIX = 0.8;
const SLIP = 0.75;
const EACH_SLIP = 0.15;
/** Shorter beginnings fit too much. */
const SHORTEST_PREFIX = 2;
const LEAST_QUALITY = 0.25;
const WORKS_WITHOUT = "asks.works_without.";

/** Words that say nothing about a game. */
export const EMPTY_WORDS = new Set(
  ("a an the of in on at to for with and or but is are be it its that this i im id me my we us our you your want wanted like looking look need some something anything game games play playing " +
    "very really quite pretty bit little lot lots much many more most so too also just only where which who what when can could would should have has had there as by from about feel feels feeling good nice great kind set takes place player players " +
    "please recommend find give show set finish").split(" "),
);

/** What more says nothing in a whole sentence. In a label it can: "Day and night" is about the day. */
export const SMALL_WORDS = new Set(
  ("he him his she her hers they them their theirs mine yours ours myself yourself himself herself itself ourselves themselves " +
    "these those someone somebody anyone anybody everyone everybody nobody everything whatever whichever whoever whose whom one ones other others another each every all both either any few several enough same such own else thing things stuff whole last big " +
    "was were been being am do does did done doing dont doesnt didnt will wont wouldnt shall may might must cannot cant couldnt shouldnt hasnt havent hadnt arent isnt wasnt werent theres thats ill ive hes shes theyre youre lets let " +
    "get gets getting got go goes going gone went come comes came make makes made put take taken took see sees seen saw know knows knew wants wanting needs needed seem seems call called say says said try tried use used using got keep " +
    "around through across along behind between during before after until since among into onto out over up down off near upon toward towards per than via if because unless whether nor however w " +
    "always ever often sometimes usually again already still yet now then here maybe perhaps actually basically literally honestly probably exactly almost even rather instead back away once etc way ways day days time times today tonight morning afternoon monday tuesday wednesday thursday friday saturday sunday real actual proper " +
    "smth sth somethin gimme lemme tryna finna cuz cos bc rly rlly def prolly bruh bro dude lmao haha omg fr lowkey highkey vibe vibes dope lit peak " +
    "video videogame videogames vidya title titles rec recs recommendation recommendations recommended suggestion suggestions suggest lookin hand hands room self order rules " +
    "best better bit ok okay hey hi hello thanks thank pls plz gonna wanna gotta kinda sorta ngl tbh imo lol idk btw ur u goated").split(" "),
);

export const saysNothing = (word: string): boolean => EMPTY_WORDS.has(word) || SMALL_WORDS.has(word);

/** Finds the aspects that a word or two could mean. It knows labels, common other words and the meanings in the list. */
export class Vocabulary {
  readonly #aspects: Aspect[];
  readonly #entries: Entry[] = [];
  readonly #byStem = new Map<string, number[]>();
  readonly #phrases = new Map<string, number[]>();
  /** What a single word means, by how it is written. */
  readonly #single = new Map<string, number[]>();

  constructor(aspects: Aspect[]) {
    this.#aspects = aspects;
    for (const [index, aspect] of aspects.entries()) this.#addAll(aspect, index);
  }

  #addAll(aspect: Aspect, index: number): void {
    const add = (phrase: string, strength: number, turn: Entry["turn"] = "more", isLabel = false) => this.#add({ aspect: index, phrase: normalizeName(phrase), strength, turn, isLabel });
    if (aspect.address.startsWith(WORKS_WITHOUT)) {
      // Who types "sound" doesn't mean a game that works without it.
      for (const no of ["no", "without"]) add(`${no} ${aspect.label}`, STRENGTH.label, "more", true);
      for (const word of OTHER_WORDS[aspect.address]?.split(", ") ?? []) add(word, STRENGTH.word);
      return;
    }
    add(aspect.label, STRENGTH.label, "more", true);
    for (const part of partsOf(aspect)) add(part, STRENGTH.part);
    const key = (aspect.address.split(".").at(-1) ?? "").replaceAll("_", " ");
    // The key of "1 player" is "one", and somebody who types that can mean anything.
    if (key !== aspect.label.toLowerCase() && !/^\d/.test(aspect.label) && !saysNothing(key)) add(key, STRENGTH.key, "more", true);
    for (const word of OTHER_WORDS[aspect.address]?.split(", ") ?? []) {
      if (word.startsWith("-")) add(word.slice(1), STRENGTH.opposite, "less");
      else add(word, STRENGTH.word);
    }
    add(`${aspect.label} ${aspect.within}`, STRENGTH.withContext, "more", true);
    if (aspect.kind !== "choice") for (const word of new Set(normalizeName(aspect.means).split(" "))) if (word.length > 3 && !EMPTY_WORDS.has(word)) add(word, STRENGTH.means);
  }

  /**
   * The best first. The more of the words fit, the better. The last word can
   * be the beginning of a longer one.
   */
  find(text: string, count: number): Meaning[] {
    const typed = wordsOf(text);
    const words = typed.filter((word) => !EMPTY_WORDS.has(word));
    const asked = words.length > 0 ? words : typed;
    if (asked.length === 0) return [];
    const close = asked.map((word, index) => this.#closeStems(word, index === asked.length - 1));
    const scores = new Map<number, { sum: number; hits: number }>();
    for (const stems of close) {
      const best = new Map<number, number>();
      for (const [stem, quality] of stems) for (const entry of this.#byStem.get(stem)!) if (quality > (best.get(entry) ?? 0)) best.set(entry, quality);
      for (const [entry, quality] of best) {
        const score = scores.get(entry) ?? { sum: 0, hits: 0 };
        scores.set(entry, { sum: score.sum + quality, hits: score.hits + 1 });
      }
    }
    const best = new Map<number, { entry: Entry; quality: number }>();
    for (const [index, { sum, hits }] of scores) {
      const entry = this.#entries[index]!;
      const asWanted = (sum / asked.length) * (hits / asked.length);
      const quality = entry.strength * asWanted * (0.65 + 0.35 * Math.min(1, hits / entry.stems.length));
      if (quality > (best.get(entry.aspect)?.quality ?? 0)) best.set(entry.aspect, { entry, quality });
    }
    return [...best]
      .map(([aspect, { entry, quality }]) => this.#meaning(aspect, entry, quality))
      .filter(({ quality }) => quality >= LEAST_QUALITY)
      .toSorted((a, b) => b.quality - a.quality)
      .slice(0, count);
  }

  /** What exactly these words mean, without guessing. Null when they aren't a label or another word for one. */
  exactly(words: string[]): Meaning | null {
    const entries = this.#phrases.get(words.map(stemOf).join(" ")) ?? [];
    // "Work" is work, and not "workers", which only has the same stem.
    const same = entries.filter((index) => this.#entries[index]!.phrase === words.join(" "));
    // And the "rules" of a game have nothing to do with "Ruling and diplomacy".
    return this.#best(same.length > 0 ? same : entries.filter((index) => this.#entries[index]!.strength !== STRENGTH.part || isSameWord(this.#entries[index]!.phrase, words.join(" "))));
  }

  /** What a misspelled word was meant to be. Only one with a meaning of its own counts, not one out of a longer label. */
  misspelled(word: string): Meaning | null {
    let fewest = slipsAllowed(word);
    let closest: number[] = [];
    for (const [known, entries] of fewest === 0 ? [] : this.#single) {
      const slips = Math.abs(known.length - word.length) > fewest ? Infinity : countSlips(asHeard(known), asHeard(word));
      if (slips > fewest) continue;
      closest = slips < fewest ? entries : [...closest, ...entries];
      fewest = slips;
    }
    return this.#best(closest);
  }

  #best(entries: number[]): Meaning | null {
    let best: Meaning | null = null;
    for (const index of entries) {
      const entry = this.#entries[index]!;
      const meaning = this.#meaning(entry.aspect, entry, entry.strength);
      if (meaning.quality > (best?.quality ?? 0)) best = meaning;
    }
    return best;
  }

  #meaning(aspect: number, entry: Entry, quality: number): Meaning {
    const found = this.#aspects[aspect]!;
    const favor = found.address.startsWith("any.") ? BLEND_FAVOR : FAVOR[found.kind];
    return { aspect: found, quality: quality * (1 + favor), turn: entry.turn, matched: entry.isLabel || entry.strength === STRENGTH.means ? null : entry.phrase };
  }

  #add(entry: Omit<Entry, "stems">): void {
    const all = wordsOf(entry.phrase);
    const telling = all.filter((word) => !EMPTY_WORDS.has(word));
    const stems = [...new Set((telling.length > 0 ? telling : all).map(stemOf))];
    if (stems.length === 0) return;
    const index = this.#entries.push({ ...entry, stems }) - 1;
    for (const stem of stems) push(this.#byStem, stem, index);
    // "Co-op" is also typed as "coop".
    if (all.length === 2) push(this.#byStem, stemOf(all.join("")), index);
    if (entry.strength < STRENGTH.part || entry.strength === STRENGTH.withContext) return;
    push(this.#phrases, all.map(stemOf).join(" "), index);
    if (all.length === 1) push(this.#single, all[0]!, index);
  }

  /** The known stems that a typed word can stand for, each with how sure that is. */
  #closeStems(word: string, isLast: boolean): Map<string, number> {
    const stem = stemOf(word);
    const close = new Map<string, number>();
    if (this.#byStem.has(stem)) close.set(stem, 1);
    for (const known of this.#byStem.keys()) {
      if (known === stem) continue;
      if (isLast && word.length >= SHORTEST_PREFIX && known.startsWith(word)) close.set(known, PREFIX);
    }
    if (close.size > 0) return close;
    const allowed = slipsAllowed(word);
    for (const known of allowed === 0 ? [] : this.#byStem.keys()) {
      if (Math.abs(known.length - stem.length) > allowed) continue;
      const slips = Math.min(countSlips(known, stem), countSlips(known, word));
      if (slips <= allowed) close.set(known, SLIP - EACH_SLIP * (slips - 1));
    }
    return close;
  }
}

/** "Fields and meadows" is about fields, and "Leading people" isn't about people. Soul, house and rock are music only among kinds of music. */
function partsOf({ address, label }: Aspect): string[] {
  const parts = address.startsWith("sound.styles.") ? [] : label.split(/,|\b(?:and|or)\b/).map((part) => wordsOf(part).filter((word) => !saysNothing(word)));
  return parts.length > 1 && parts.every((words) => words.length === 1) ? parts.flat() : [];
}

export const wordsOf = (text: string): string[] => normalizeName(text).split(" ").filter(Boolean);

/** But for one of them being the plural of the other. */
const isSameWord = (a: string, b: string): boolean => singular(a) === singular(b);
const singular = (word: string): string => word.replace(/ies$/, "y").replace(/s$/, "");

/** "Mistery" is a mystery, and no mastery. */
const asHeard = (word: string): string => word.replaceAll("y", "i");

function slipsAllowed(word: string): number {
  if (word.length < 4 || /^\d+$/.test(word)) return 0;
  return word.length < 7 ? 1 : 2;
}

/** Cuts endings, so that "puzzles" finds "puzzle" and "scarier" finds "scary". It needn't be a word, only the same for both. */
export function stemOf(word: string): string {
  let stem = word;
  if (stem.length > 4) stem = stem.replace(/(ies|ier|iest)$/, "y");
  if (stem.length > 3) stem = stem.replace(/(ss|x|z|ch|sh)es$/, "$1").replace(/([^sui])s$/, "$1");
  const whole = stem;
  if (stem.length > 5) stem = stem.replace(/(ing|er)$/, "");
  const isCut = stem !== whole;
  if (stem.length > 4) stem = stem.replace(/ed$/, "");
  if (stem.length > 3) stem = stem.replace(/([bdgklmnprt])\1$/, "$1");
  // A "career" isn't a "care", and a "driver" lost its "e" already.
  return stem.length > 3 && !isCut ? stem.replace(/e$/, "") : stem;
}

function push<K>(lists: Map<K, number[]>, key: K, value: number): void {
  const list = lists.get(key);
  if (!list) lists.set(key, [value]);
  else if (list.at(-1) !== value) list.push(value);
}
