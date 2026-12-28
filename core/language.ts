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
export const rootOf = (language: Language): "" | `/${Exclude<Language, "en">}` => (language === "en" ? "" : `/${language}`);
export const ROOT = rootOf(LANGUAGE);

/** The same parts, functions and all, with any words in them. What has a `props` is a piece of a page and stays as it is. */
type Texts<Text> = Text extends string ? string
  : Text extends (...given: infer Given) => infer Says ? (...given: Given) => Texts<Says>
  : Text extends { props: unknown } | RegExp ? Text
  : Text extends object ? { [Part in keyof Text]: Texts<Text[Part]> } : Text;

/**
 * A text in both languages, side by side. Without the German one the types
 * fail. A build keeps only its own (`app/texts/cut.ts` cuts the other out),
 * so nothing of the other language ever travels.
 */
export function both(en: string, de: string): string;
export function both<Text>(en: Text, de: Texts<NoInfer<Text>>): Texts<Text>;
export function both(en: unknown, de: unknown): unknown {
  return LANGUAGE === "de" ? de : en;
}

/**
 * Marks a list whose names stand in both languages, "hope / Hoffnung". The
 * English one also makes the address of a word, so the German build keeps it.
 * The English build has only its own (`app/texts/cut.ts`).
 */
export const named = <List>(list: List): List => list;
/** One name of such a list: `en` for addresses and files, and `text` for whoever reads it. */
export function nameIn(line: string): { en: string; text: string } {
  const [en, de] = line.split(" / ") as [string, string?];
  return { en, text: LANGUAGE === "de" ? (de ?? en) : en };
}

/** Where a page is in a language. `path` is without the part that says the language, as inside of the pages. */
export const pathIn = (language: Language, path: string): string => (language === "en" ? path : `${rootOf(language)}${path.replace(/^\/(?=$|\?)/, "")}`);

/** The language that an address with its first part belongs to. */
export const languageOf = (path: string): Language => LANGUAGES.find((language) => language !== "en" && (path === rootOf(language) || path.startsWith(`${rootOf(language)}/`))) ?? "en";

/** An address as the browser and the server's requests have it, without the part that says the language. */
export const withoutRoot = (path: string): string => (ROOT !== "" && (path === ROOT || path.startsWith(`${ROOT}/`)) ? path.slice(ROOT.length) || "/" : path);

/** The same for a place as the router has it. Inside of the pages `useLocation` leaves the language out, and `useNavigation` and the router's own state don't. */
export const placeWithoutRoot = <Place extends { pathname: string }>(place: Place): Place => (ROOT === "" ? place : { ...place, pathname: withoutRoot(place.pathname) });

/** A number as people of this language write it. */
export const inDigits = (number: number): string => number.toLocaleString(LANGUAGE);

/** What somebody typed or a word that stands for itself, in the quotation marks of this language. */
export const inQuotes = (text: string): string => (LANGUAGE === "de" ? `„${text.replace(/^„(.+)“$/, "$1")}“` : `“${text}”`);
