import { looksFor, readCatalogQuery } from "../../core/catalog/query.ts";
import { onPlanet } from "../planet.server";
import { findWished } from "../wished.server.ts";
import type { Route } from "./+types/games-found";

/** What an address shows on the planet: a choice for as long as somebody points at it, or what is there already, for a tab whose map is an old one. */
export async function loader({ request, url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  return onPlanet(looksFor(query) ? (await findWished(query, request)).placed : null);
}
