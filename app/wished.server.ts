import type { CatalogQuery } from "../core/catalog/query.ts";
import { type FoundPage, findWished as find } from "../core/find/index.ts";
import { calculateForPage, visitorOf } from "./calculating/ask.server.ts";
import { sql } from "./database.server.ts";

/** The games that somebody asks for on "All games". What feels like another game is compared with all of them, so a worker does that. */
export const findWished = (query: CatalogQuery, request: Request, withPlaces = true): Promise<FoundPage> =>
  find(sql, query, { withPlaces, byFeel: (wish) => calculateForPage("alike", wish, visitorOf(request)) });
