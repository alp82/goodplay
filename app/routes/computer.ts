import { PAGE_SIZE } from "../../core/catalog/query.ts";
import { catalogHint } from "../../core/catalog/search.ts";
import { JSON_BYTES } from "../body.ts";
import { CHARTS } from "../charts/address.ts";
import { readComputer, readNeeds } from "../../core/computer/index.ts";
import { sql } from "../database.server.ts";
import { readJson } from "../read-json.server.ts";
import { findWished } from "../wished.server.ts";
import type { Route } from "./+types/computer";

const headers = { "Cache-Control": "private, no-store" };
const reply = (value: unknown) => Response.json(value, { headers });
const refuse = (status: number) => new Response(null, { status, headers });
export const loader = () => refuse(405);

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
    const best = query.sort === "best";
    const rest = best && url.searchParams.has("rest");
    const start = Number(url.searchParams.get("offset"));
    if (!Number.isSafeInteger(start) || start < 0 || start % PAGE_SIZE !== 0) return refuse(400);
    const page = 1 + start / PAGE_SIZE;
    const found = await findWished({ ...query, page, ...(rest && { sort: query.text ? "relevance" : "popular" }) }, request,
      { computer: pc, withPlaces: false, ...(best && { scored: !rest }) });
    const games = rest && found.without ? [] : found.games;
    return reply({ games: games.map((game) => ({ ...game, hint: hint(game.id) })), more: games.length === PAGE_SIZE && (page < found.pageCount || found.hasMoreThanTotal) });
  } catch {
    return refuse(503);
  }
}
