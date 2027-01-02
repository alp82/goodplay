import { createContext } from "react";

/** The word that this one page's scripts carry. Only the server knows it, and a browser hides it from every script. */
export const Nonce = createContext<string | undefined>(undefined);

/** The server's number for this request, shown on error pages so a visitor can name it. */
export const RequestId = createContext<string | undefined>(undefined);

/** Where a form may lead: to us, and from there on to whoever somebody signs in with. */
const FORMS = ["'self'", "https://accounts.google.com", "https://discord.com", "https://steamcommunity.com"];

/**
 * What a page may load and run. A script that somebody has smuggled into a page
 * lacks the word, so no browser runs it. Styles may stand in the page, because
 * every wall says there how big its covers are. Only where visits are counted
 * may one more script run, by its full address, and talk to its own server.
 */
export const policyFor = (nonce: string, { isDev, visits, errors }: { isDev: boolean; visits: { script: string; answers: string } | null; errors?: string | null }): string => [
  "default-src 'none'",
  `script-src 'self' 'nonce-${nonce}'${visits ? ` ${visits.script}` : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  // The development server tells the page over a socket that something has changed.
  `connect-src 'self'${isDev ? " ws:" : ""}${visits ? ` ${visits.answers}` : ""}${errors ? ` ${errors}` : ""}`,
  `form-action ${FORMS.join(" ")}`,
  "manifest-src 'self'",
  "base-uri 'self'",
  "frame-src https://www.youtube-nocookie.com",
  "frame-ancestors 'none'",
].join("; ");
