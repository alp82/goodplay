import type { GamePage } from "../../core/catalog/game.ts";
import { type Language, LANGUAGE } from "../../core/language.ts";

/**
 * What a game is about, in the language of the page where there is such a text,
 * and in English otherwise. The one place where a page asks for it: a source of
 * German texts comes in here.
 */
export function summaryOf({ summary }: Pick<GamePage["game"], "summary">): { text: string; language: Language } | null {
  return summary ? { text: summary, language: "en" } : null;
}

/** For the element that holds a text. The language of the page itself needs no mark. */
export const langOf = (language: Language): Language | undefined => (language === LANGUAGE ? undefined : language);
