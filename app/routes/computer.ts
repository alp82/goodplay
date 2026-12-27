import { type CatalogQuery, LAST_PAGE, PAGE_SIZE } from "../../core/catalog/query.ts";
import { catalogHint } from "../../core/catalog/search.ts";
import { JSON_BYTES } from "../body.ts";
import { CHARTS } from "../charts/address.ts";
import { bothParts, findScored, findUnscored, readHanging } from "../charts/charts.server.ts";
import { type Computer, readComputer, readNeeds } from "../../core/computer/index.ts";
import type { FoundPage } from "../../core/find/index.ts";
import { sql } from "../database.server.ts";
import { readJson } from "../read-json.server.ts";
import { findWished } from "../wished.server.ts";
import type { Route } from "./+types/computer";

const headers = { "Cache-Control": "private, no-store" };
const reply = (value: unknown) => Response.json(value, { headers });
const refuse = (status: number) => new Response(null, { status, headers });
export const loader = () => refuse(405);

/** The same games as without a computer. Only a list of the best has a second part. */
async function pageOf(query: CatalogQuery, isRest: boolean, request: Request, computer: Computer) {
  if (query.sort !== "best") return findWished(query, request, { computer, withPlaces: false });
  if (isRest) {
    const unscored = await findUnscored(query, request, { computer });
    return unscored.without ? { ...unscored, games: [] } : unscored;
  }
  const scored = await findScored(query, request, { computer });
  return scored.without ? bothParts(scored, await findUnscored({ ...query, page: 1 }, request, { computer })).found : scored;
}

export async function action({ request, params, url }: Route.ActionArgs) {
  try {
    if (request.method !== "POST") return refuse(405);
    if (!["game", "top-games"].includes(params.what)) return refuse(404);
    const pc = readComputer(await readJson(request, JSON_BYTES["computer/:what"]));
    if (!pc) return refuse(400);
    const needs = await readNeeds(sql);
    const hint = (id: number) => catalogHint(needs.get(id), pc);
    if (params.what === "game") return reply(hint(Number(url.searchParams.get("id"))));
    const query = CHARTS.read(url.searchParams);
    const start = Number(url.searchParams.get("offset"));
    const page = 1 + start / PAGE_SIZE;
    if (!Number.isSafeInteger(page) || page < 1 || page > LAST_PAGE) return refuse(400);
    const isRest = url.searchParams.has("rest");
    const batch = ({ games, pageCount }: Pick<FoundPage, "games" | "pageCount">) => ({ games: games.map((game) => ({ ...game, hint: hint(game.id) })), more: games.length === PAGE_SIZE && page < pageCount });
    if (isRest || page !== query.page) return reply(batch(await pageOf({ ...query, page }, isRest, request, pc)));
    // With its first games comes all that stands around the list, so that everything changes at once.
    const { found: { games, ...found }, rest: _, ...around } = await readHanging(query, request, pc);
    return reply({ ...batch({ games, pageCount: found.pageCount }), around: { found, ...around } });
  } catch {
    return refuse(503);
  }
}
