import { OTHER_MAP } from "../../core/planet/address.ts";
import { PLANET_HEADERS } from "../../core/planet/sheets.ts";
import { type Visitor, visitorOf } from "../calculating/ask.server.ts";
import { readMix } from "../feel/query.ts";
import { planet } from "../planet.server";
import { readGround, wordPlanet } from "../word-planet.server";
import { fileAmong, gamesAmong } from "../word-planet/among.server.ts";
import { readWall } from "../word-planet/walls.server.ts";
import type { Route } from "./+types/planet-words";

/** What the planet of words asks for: the file that it begins with, which one is the newest, and the wall of one word, or of those that a moon joins. */
export async function loader({ params: { what, of }, url, request }: Route.LoaderArgs) {
  if (of === undefined) {
    if (what === "now") return Response.json(await readGround(), { headers: { "Cache-Control": "no-store" } });
    if (what === "only") return only(url.searchParams, visitorOf(request));
    const file = wordPlanet.read(what);
    return file ? new Response(new Uint8Array(file), { headers: { ...PLANET_HEADERS, "Content-Type": "application/octet-stream" } }) : gone();
  }
  // A page that has been open since before would put other games' names below its covers.
  const map = url.searchParams.get("map");
  if (map !== null && !(await planet.isNumberedLike(map))) return other();
  const games = what === "wall" ? await readWall([...new Set(of.split(","))], await gamesAmong(readMix(url.searchParams), visitorOf(request))) : null;
  return games ? Response.json(games, { headers: { "Cache-Control": "public, max-age=600" } }) : gone();
}

/** The same planet with only the games on it that the line leaves. */
async function only(params: URLSearchParams, visitor: Visitor): Promise<Response> {
  const map = params.get("map");
  if (map === null || !(await planet.isNumberedLike(map))) return other();
  const file = await fileAmong(readMix(params), map, visitor);
  return file ? new Response(new Uint8Array(file), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=600" } }) : gone();
}

const other = () => new Response(null, { status: OTHER_MAP, headers: { "Cache-Control": "no-store" } });
const gone = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
