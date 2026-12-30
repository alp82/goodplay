import { type Language, languageOf, LANGUAGES, pathIn, rootOf } from "../core/language.ts";

/**
 * Which language a page comes in. An address with its language in it always
 * keeps it. For all others the server decides before it makes the page: by what
 * somebody chose at the top of a page, and without that by their browser.
 */

/** What somebody chose. The server has to know it before the first page, so it is a cookie. */
const CHOICE = "goodplay.language";
/** Seconds: a year. */
const KEPT = 365 * 24 * 60 * 60;
export const choiceCookie = (language: Language, isSecure: boolean): string => `${CHOICE}=${language}; Path=/; Max-Age=${KEPT}; SameSite=Lax${isSecure ? "; Secure" : ""}`;

const chosen = (cookies = ""): Language | undefined => {
  const says = new RegExp(`(?:^|;\\s*)${CHOICE.replace(".", "\\.")}=([^;]*)`).exec(cookies)?.[1];
  return LANGUAGES.find((language) => language === says);
};

/** The one of ours that a browser likes best, by the numbers it gives. Between equal ones the first counts, and "de-AT" is German. */
export function likedBest(accepted = ""): Language | undefined {
  const liked = accepted.split(",").flatMap((one) => {
    const [tag = "", ...rest] = one.split(";").map((part) => part.trim().toLowerCase());
    const language = LANGUAGES.find((ours) => ours === tag.split("-")[0]);
    const weight = rest.find((part) => part.startsWith("q="))?.slice(2) ?? "1";
    return language && /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(weight) && Number(weight) > 0 ? [{ language, weight: Number(weight) }] : [];
  });
  return liked.toSorted((a, b) => b.weight - a.weight)[0]?.language;
}

/** What people open as a page of its own, by its English address. The link in a mail has its language already. */
const PAGES = /^\/(?:$|(?:games|top-games|which-game|lists|shared-list\/[^/]+|for-you|about|privacy|sign-in|sign-up|use-with-ai|connect|account|game\/[^/]+|feel(?!\/(?:suggest|atlas\/[^/]+)\/?$)(?:\/[^/]+){0,3})\/?$)/i;
/** With one of these an address comes from a mail, or somebody comes back from signing in or from Steam. They go on in the language that they left. */
const COMES_BACK = ["forgot", "mail", "problem", "steam"];

/** What a request says, with the names of its headers in small letters. */
export interface Asked {
  method: string;
  path: string;
  /** With its question mark, or nothing. */
  search: string;
  headers: { [name: string]: string | string[] | undefined };
}

const refererOf = ({ headers }: Asked): URL | null => (typeof headers.referer === "string" && URL.canParse(headers.referer) ? new URL(headers.referer) : null);
/** Whoever comes from a page of ours reads its language already. So a browser without cookies can change it too. */
const isFromUs = (asked: Asked): boolean => {
  const site = asked.headers["sec-fetch-site"];
  return site === undefined ? refererOf(asked)?.host === asked.headers.host : site === "same-origin";
};
const isPage = ({ method, path, headers }: Asked): boolean =>
  (method === "GET" || method === "HEAD") && String(headers.accept ?? "").includes("text/html") && ["document", undefined].includes(headers["sec-fetch-dest"] as string | undefined)
  && PAGES.test(languageOf(path) === "en" ? path : path.slice(rootOf(languageOf(path)).length) || "/");

/** `to`: the same page in another language, where it should open in that one. `chose`: what somebody has just chosen, when no script could say it. */
export function languageFor(asked: Asked): { isPage: boolean; to?: string; chose?: Language } {
  if (!isPage(asked)) return { isPage: false };
  const here = languageOf(asked.path);
  if (isFromUs(asked)) {
    // Between our languages leads only the switcher.
    const before = refererOf(asked);
    return { isPage: true, ...(before && languageOf(before.pathname) !== here && { chose: here }) };
  }
  if (rootOf(here) || COMES_BACK.some((name) => new URLSearchParams(asked.search).has(name))) return { isPage: true };
  const wanted = chosen(asked.headers.cookie as string | undefined) ?? likedBest(asked.headers["accept-language"] as string | undefined);
  return { isPage: true, ...(wanted && rootOf(wanted) && { to: pathIn(wanted, asked.path + asked.search) }) };
}
