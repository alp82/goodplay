import { data } from "react-router";
import { findableGames } from "../../core/catalog/findable.ts";
import { gamePath } from "../../core/catalog/names.ts";
import { getFilterOptions } from "../../core/catalog/overview.ts";
import { PAGE_SIZE } from "../../core/catalog/query.ts";
import { countPlays } from "../../core/catalog/ways.ts";
import { hasGerman, homeAddress, readOwner } from "../../core/config.ts";
import { LANGUAGES, pathIn } from "../../core/language.ts";
import { keep } from "../calculating/kept.ts";
import { sql } from "../database.server";
import { canGuess } from "../feel/riddle.server.ts";
import { sitemaps } from "../sitemaps.server.ts";
import type { Route } from "./+types/sitemap";
import { placesWith } from "../word-planet.server";

const PAGES = ["/", "/games", "/top-games", "/for-you", "/about"];
/** The lists leave its games out, so this one is empty. */
const EMPTY_THEME = "erotic";
/** It has megabytes, and changes with the scores. */
const GOOD_FOR = 6 * 60 * 60_000;

const readMap = keep(async () => {
  const home = homeAddress();
  if (!home) throw data(null, { status: 404 });
  const [options, plays, games, hasRiddles] = await Promise.all([getFilterOptions(sql), countPlays(sql), findableGames(sql), canGuess(sql)]);
  const company = Object.entries(plays).map(([slug, count]) => ({ slug, games: count }));
  const lists = Object.entries({ play: company, genre: options.genres, theme: options.themes, platform: options.platforms })
    .flatMap(([kind, all]) => all.filter(({ slug, games: count }) => count >= PAGE_SIZE && slug !== EMPTY_THEME).map(({ slug }) => `/top-games?${kind}=${slug}`));
  const paths = [...PAGES, ...(hasRiddles ? ["/which-game"] : []), ...(readOwner() ? ["/privacy"] : []), ...lists, ...placesWith(PAGE_SIZE)];
  const inAll = (list: string[]) => (hasGerman() ? LANGUAGES : ["en" as const]).flatMap((language) => list.map((path) => pathIn(language, path)));
  return sitemaps(home, inAll(paths), inAll(games.map(gamePath)));
}, GOOD_FOR);

/** The pages that search engines should know. Only a public site has one. */
export async function loader({ request }: Route.LoaderArgs) {
  if (!homeAddress()) throw data(null, { status: 404 });
  const xml = (await readMap()).get(new URL(request.url).pathname);
  if (!xml) throw data(null, { status: 404 });
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
