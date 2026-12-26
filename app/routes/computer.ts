import { PAGE_SIZE } from "../../core/catalog/query.ts";
import { cardsOf } from "../../core/catalog/search.ts";
import { JSON_BYTES } from "../body.ts";
import { CHARTS } from "../charts/address.ts";
import { compareNeeds, readComputer, readNeeds } from "../computer/data.ts";
import { playableFirst } from "../computer/order.ts";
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
    const hint = (id: number) => compareNeeds(needs.get(id), pc);
    if (params.what === "game") return reply(hint(Number(url.searchParams.get("id"))));
    const query = CHARTS.read(url.searchParams);
    const best = query.sort === "best";
    const rest = best && url.searchParams.has("rest");
    const start = Number(url.searchParams.get("offset"));
    if (!Number.isSafeInteger(start) || start < 0) return refuse(400);
    const found = await findWished(rest ? { ...query, sort: query.text ? "relevance" : "popular" } : query, request,
      { withPlaces: "all", ...(best && { scored: !rest }) });
    const order = rest && found.without ? [] : playableFirst(found.placed, hint);
    const page = order.slice(start, start + PAGE_SIZE * 3);
    const cards = new Map((await cardsOf(sql, page)).map((game) => [game.id, game]));
    return reply({ games: page.map((id) => ({ ...cards.get(id), hint: hint(id) })), more: start + page.length < order.length });
  } catch {
    return refuse(503);
  }
}
