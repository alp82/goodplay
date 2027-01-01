import { MOST_WISHES } from "../../core/feel/query.ts";
import { JSON_BYTES } from "../body.ts";
import { sql } from "../database.server.ts";
import { atlasOf } from "../feel/atlas.server.ts";
import { atlasMatches } from "../feel/atlas-matches.server.ts";
import { readJson } from "../read-json.server.ts";
import type { Route } from "./+types/atlas";

function gameId(segment: string) {
  if (!/^[1-9]\d{0,9}$/.test(segment) || Number(segment) > 2_147_483_647) throw new Response(null, { status: 404 });
  return Number(segment);
}

/** Only that game's public traits. A person's marks stay on the page. */
export async function loader({ params }: Route.LoaderArgs) {
  return { words: await atlasOf(sql, gameId(params.id)) };
}

/** The selection stays out of addresses, logs and caches. */
export async function action({ params, request }: Route.ActionArgs) {
  const id = gameId(params.id);
  const bad = new Response(null, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (request.method !== "POST") return bad;
  const data = await readJson(request, JSON_BYTES["feel/atlas/:id"]);
  if (!data || typeof data !== "object" || !("keys" in data) || !("page" in data)) return bad;
  const { keys, page } = data;
  if (!Array.isArray(keys) || !keys.length || keys.length > MOST_WISHES || !keys.every((key) => typeof key === "string")) return bad;
  if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 0) return bad;
  const found = await atlasMatches(sql, id, keys, page);
  return found ? Response.json(found, { headers: { "Cache-Control": "no-store" } }) : bad;
}
