import { LANGUAGE } from "../core/language.ts";

/** It comes from the server and only to those who read German, so that no script carries it. */
const OFFER = { says: "GoodPlay auf Deutsch?", yes: "Ja, gern", no: "Nein danke" };
/** Browsers name first what somebody likes best. */
const LIKES_GERMAN = /^\s*de\b/i;

/** For whoever comes to an English page with a German browser. */
export const offerFor = (request: Request): { offer?: typeof OFFER } =>
  LANGUAGE === "en" && LIKES_GERMAN.test(request.headers.get("accept-language") ?? "") ? { offer: OFFER } : {};
