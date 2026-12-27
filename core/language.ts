/**
 * The languages of the site. English and German are two builds of the same
 * code: each has only its own texts, and which one it is stands fixed in it.
 * docs/recipes/language.md says how to write a text.
 */
export const LANGUAGES = ["en", "de"] as const;
export type Language = (typeof LANGUAGES)[number];

/** The language of this build. Where Node runs a file as it is, `GOODPLAY_LANGUAGE` says it, and without that it is English. */
export const LANGUAGE: Language = process.env.GOODPLAY_LANGUAGE === "de" ? "de" : "en";

/** Below this stand the pages of a language. The English ones stay where they always were. */
export const rootOf = (language: Language): "" | "/de" => (language === "de" ? "/de" : "");
export const ROOT = rootOf(LANGUAGE);

/**
 * A text in both languages, side by side. Without the German one the types
 * fail. A build keeps only its own (`app/texts/cut.ts` cuts the other out),
 * so nothing of the other language ever travels.
 */
export function both(en: string, de: string): string;
export function both<Text>(en: Text, de: NoInfer<Text>): Text;
export function both(en: unknown, de: unknown): unknown {
  return LANGUAGE === "de" ? de : en;
}

/** An address as the browser and the server's requests have it, without the part that says the language. */
export const withoutRoot = (path: string): string => (ROOT !== "" && (path === ROOT || path.startsWith(`${ROOT}/`)) ? path.slice(ROOT.length) || "/" : path);

/** A number as people of this language write it. */
export const inDigits = (number: number): string => number.toLocaleString(LANGUAGE);
