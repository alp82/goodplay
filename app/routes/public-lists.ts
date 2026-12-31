import { discover } from "../../core/accounts/index.ts";
import { sql } from "../database.server";
import type { Route } from "./+types/public-lists";

export const headers = () => ({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
export async function loader({ request }: Route.LoaderArgs) {
  const query = new URL(request.url).searchParams;
  const game = Number(query.get("game")),
    page = Number(query.get("page"));
  if (!Number.isInteger(game) || game < 0 || game > 2147483647 || !Number.isInteger(page) || page < 0 || page > 100000)
    throw new Response(null, { status: 400, headers: headers() });
  return Response.json(await discover(sql, game, page, query.has("sample") ? 3 : undefined), { headers: headers() });
}
