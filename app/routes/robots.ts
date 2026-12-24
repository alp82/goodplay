import { homeAddress } from "../../core/config.ts";

/**
 * What programs shouldn't ask for: answers for scripts, pages about one person,
 * and mixes without end, each of which has to be worked out. Covers aren't ours
 * to pass on, and whoever collects pictures would have us fetch all of them.
 */
const NOT_FOR_PROGRAMS = ["/*.data", "/taste/", "/account", "/sign-", "/feel/", "/feel?", "/games?q=", "/games?at=", "/games?*&", "/*side=", "/pictures/", "/planet/"];

export function loader() {
  const home = homeAddress();
  const lines = home ? [...NOT_FOR_PROGRAMS.map((path) => `Disallow: ${path}`), "", `Sitemap: ${home}/sitemap.xml`] : ["Disallow: /"];
  return new Response(["User-agent: *", ...lines, ""].join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
