import { readCatalogQuery } from "../../core/catalog/query.ts";
import { onPlanet } from "../planet.server";
import { findWished } from "../wished.server.ts";
import type { Route } from "./+types/games-found";

/** What a choice would leave on the planet, for as long as somebody points at it. */
export async function loader({ request, url }: Route.LoaderArgs) {
  const { placed } = await findWished(readCatalogQuery(url.searchParams), request);
  return onPlanet(placed);
}
