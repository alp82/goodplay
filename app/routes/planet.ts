import { OTHER_MAP } from "../../core/planet/address.ts";
import { cardsOf } from "../../core/catalog/search.ts";
import { PLANET_HEADERS } from "../../core/planet/sheets.ts";
import { sql } from "../database.server";
import { planet } from "../planet.server";
import { inOwnTitles } from "../titles.server.ts";
import type { Route } from "./+types/planet";

/** What the planet asks for while somebody flies. It is one route, because every page brings along a list of all of them. */
export async function loader({ params, url }: Route.LoaderArgs) {
  const [name = "", number] = params["*"].split("/");
  // What the games on one of the largest sheets are called, and their scores. Who only looks from far away needs none of it.
  if (name === "games") {
    const map = url.searchParams.get("map");
    if (map !== null && map !== planet.shown?.file) return new Response(null, { status: OTHER_MAP, headers: { "Cache-Control": "no-store" } });
    return answer(await inOwnTitles(await cardsOf(sql, planet.gamesOn(Number(number)))));
  }
  // The piece around one game, for that game's page.
  if (name === "around") return answer(planet.around(Number(number), url.searchParams.has("phone")));
  // The covers beside it, behind the head of its page.
  if (name === "beside") return answer(planet.beside(Number(number)));
  return number === undefined ? fileOf(name) : gone();
}

const answer = (content: unknown) => Response.json(content, { headers: { "Cache-Control": "public, max-age=600" } });
const gone = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/** A part of the planet. The finished site hands them out before anything gets here (`serve.ts`), so what comes here is mostly gone. */
async function fileOf(name: string): Promise<Response> {
  const file = await planet.read(name);
  if (!file) return gone();
  return new Response(new Uint8Array(file), { headers: { ...PLANET_HEADERS, "Content-Type": name.endsWith(".webp") ? "image/webp" : "application/octet-stream" } });
}
