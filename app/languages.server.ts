import { hasGerman } from "../core/config.ts";
import { LANGUAGE } from "../core/language.ts";

/** It comes from the server and only to those who read German, so that no script carries it. */
const OFFER = { says: "GoodPlay auf Deutsch?", yes: "Ja, gern", no: "Nein danke" };
/** Browsers name first what somebody likes best. */
const LIKES_GERMAN = /^\s*de\b/i;

/** What pages say about the other language, and nothing at all as long as there is none. */
export const languagesFor = (request: Request): { languages?: { offer?: typeof OFFER } } =>
  hasGerman() ? { languages: LANGUAGE === "en" && LIKES_GERMAN.test(request.headers.get("accept-language") ?? "") ? { offer: OFFER } : {} } : {};
