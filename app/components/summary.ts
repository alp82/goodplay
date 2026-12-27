import type { GamePage } from "../../core/catalog/game.ts";
import { type Language, LANGUAGE } from "../../core/language.ts";

/** `inGerman` is Steam's text, and only a German page has it. */
export type Described = Pick<GamePage["game"], "summary"> & { inGerman?: string | null };

/**
 * What a game is about, in the language of the page where there is such a text,
 * and in English otherwise. The one place where a page asks for it.
 */
export function summaryOf({ summary, inGerman }: Described): { text: string; language: Language } | null {
  if (inGerman) return { text: inGerman, language: "de" };
  return summary ? { text: summary, language: "en" } : null;
}

/** For the element that holds a text. The language of the page itself needs no mark. */
export const langOf = (language: Language): Language | undefined => (language === LANGUAGE ? undefined : language);
