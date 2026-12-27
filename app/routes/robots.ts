import { hasGerman, homeAddress } from "../../core/config.ts";
import { pathIn } from "../../core/language.ts";
import { INDEX } from "../sitemaps.server.ts";
import { groupPath, wordPath } from "../word-planet/groups.ts";
import { LANDS, ROUND_OF_WORDS } from "../word-planet/words.ts";

/**
 * What programs shouldn't ask for: answers for scripts, pages about one person,
 * and mixes without end, each of which has to be worked out. Shared links can show our own composition.
 * Covers and sheets on their own stay on this site.
 */
const NOT_FOR_PROGRAMS = ["/*.data", "/taste/", "/account", "/sign-", "/feel/", "/feel?", "/games?q=", "/games?at=", "/games?*&", ...["q=", "words=", "like=", "more=", "lots=", "less=", "never=", "*&"].map((asked) => `/top-games?${asked}`), "/top-games/", "/*side=", "/pictures/", "/planet/"];
/** Below an address that is forbidden, and longer than it, so they go first. Of the words by feel each one and each group has its page, and nothing comes after it. */
const STILL_FOR_PROGRAMS = [...ROUND_OF_WORDS.map(({ slug }) => wordPath([slug])), ...LANDS.map(({ name }) => groupPath(name))];

/** The same below /de, once that is there. What begins with a star is about all addresses already. */
const inAll = (paths: string[]) => (hasGerman() ? [...paths, ...paths.filter((path) => !path.startsWith("/*")).map((path) => pathIn("de", path))] : paths);

export function loader() {
  const home = homeAddress();
  const lines = home ? ["Allow: /share/", ...inAll(NOT_FOR_PROGRAMS).map((path) => `Disallow: ${path}`), ...inAll(STILL_FOR_PROGRAMS).map((path) => `Allow: ${path}$`), ...(hasGerman() ? ["Allow: /de/share/"] : []), "", `Sitemap: ${home}${INDEX}`] : ["Disallow: /"];
  return new Response(["User-agent: *", ...lines, ""].join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
