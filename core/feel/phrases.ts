import { type Meaning, saysNothing, type Vocabulary, wordsOf } from "./vocabulary.ts";

export const LONGEST_PHRASE = 5;
const ARTICLES = new Set(["a", "an", "the"]);

/**
 * Cuts words into phrases that mean something, and single words that don't.
 * Long phrases win: "short story-driven" is short and story-driven, and not a
 * short story with something driven.
 */
export function phrasesOf(vocabulary: Vocabulary, words: string[]): (Meaning | string)[] {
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
      // In a sentence nothing goes wrong with a board game, and "go" alone is one.
      if (score <= own.score || (length === 1 && words.length > 1 && saysNothing(phrase[0]!))) continue;
      const meaning = vocabulary.exactly(phrase);
      if (meaning) own = { score, phrases: [meaning, ...best[from + length]!.phrases] };
    }
    best[from] = own;
  }
  return best[0]!.phrases;
}

/** What words say without a game that is called so. */
export function sayingOf(vocabulary: Vocabulary, text: string): "one thing" | "several things" | "something unknown" | "nothing known" {
  const phrases = phrasesOf(vocabulary, wordsOf(text)).filter((phrase) => typeof phrase !== "string" || !saysNothing(phrase));
  const known = phrases.filter((phrase) => typeof phrase !== "string").length;
  if (known === phrases.length) return known > 1 ? "several things" : "one thing";
  return known > 0 ? "something unknown" : "nothing known";
}

/** The meaning of something longer that the list knows and that these words are only a part of. */
export function phraseAround(vocabulary: Vocabulary, words: string[], index: number, length: number, from = 0): { meaning: Meaning; start: number } | null {
  for (let start = Math.max(from, index + length - LONGEST_PHRASE); start <= index; start += 1) {
    for (let end = index + length; end <= Math.min(words.length, start + LONGEST_PHRASE); end += 1) {
      const meaning = end - start > length ? vocabulary.exactly(words.slice(start, end)) : null;
      if (meaning) return { meaning, start };
    }
  }
  return null;
}
