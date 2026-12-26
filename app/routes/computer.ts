import { PAGE_SIZE } from "../../core/catalog/query.ts";
import { cardsOf } from "../../core/catalog/search.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { CHARTS, GAMES } from "../charts/address.ts";
import { answers, valid, type Hint } from "../computer/stand-in.ts";
import { sql } from "../database.server.ts";
import { readJson } from "../read-json.server.ts";
import { findWished } from "../wished.server.ts";
import type { ActionFunctionArgs } from "react-router";

const headers = { "Cache-Control": "private, no-store" };
const reply = (value: unknown) => Response.json(value, { headers });

// Only public catalog data survives a request. Don't guess for console exclusives.
let computers: Set<number> | undefined;
async function supported() {
  return computers ??= new Set((await sql<{id: number}[]>`select game_id as id from catalog where platform_ids && array[6,14,3]`).map(({ id }) => id));
}

export async function action({ request, params }: ActionFunctionArgs) {
  try {
    if (!import.meta.env.DEV) return new Response(null, { status: 404 });
    const url = new URL(request.url);
    const machine = await readJson(request, 64);
    if (request.method !== "POST" || !valid(machine)) return new Response(null, { status: 400, headers });
    const [feel, ids] = await Promise.all([readFeel(sql), supported()]);
    const estimate = answers(feel?.prints, machine);
    const hint = (id: number) => ids.has(id) ? estimate(id) : null;
    if (params.what === "game") return reply(hint(Number(url.searchParams.get("id"))));
    const query = (params.what === "games" ? GAMES : CHARTS).read(url.searchParams);
    const best = params.what === "top-games" && query.sort === "best";
    const rest = best && url.searchParams.has("rest");
    const found = await findWished(rest ? { ...query, sort: query.text ? "relevance" : "popular" } : query, request,
      { withPlaces: "all", ...(best && { scored: !rest }) });
    const buckets: Record<NonNullable<Hint> | "unknown", number[]> = { well: [], enough: [], unknown: [], short: [] };
    if (!rest || !found.without) for (const id of found.placed) buckets[hint(id) ?? "unknown"].push(id);
    const order = Object.values(buckets).flat();
    const start = Number(url.searchParams.get("offset")) || 0;
    const page = order.slice(start, start + PAGE_SIZE * 3);
    const cards = new Map((await cardsOf(sql, page)).map((game) => [game.id, game]));
    return reply({ games: page.map((id) => ({ ...cards.get(id), hint: hint(id) })), more: start + page.length < order.length });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
