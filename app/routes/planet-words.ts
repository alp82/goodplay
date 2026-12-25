import { cardsOf } from "../../core/catalog/search.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { OTHER_MAP } from "../../core/planet/address.ts";
import { PLANET_HEADERS } from "../../core/planet/sheets.ts";
import { sql } from "../database.server";
import { planet } from "../planet.server";
import { readGround, wordPlanet } from "../word-planet.server";
import { fileAmong, gamesAmong } from "../word-planet/among.server.ts";
import type { Route } from "./+types/planet-words";

/** A game on the wall of a word: what its cover needs, and what stands below it. */
export type WallGame = Pick<GameCard, "id" | "name" | "slug" | "coverImageId" | "releaseYear" | "scoreState" | "combined" | "critics" | "players"> & { place: number | null; color: number };

/** So many words can be one moon. */
const TOGETHER = 3;

/** What the planet of words asks for: the file that it begins with, which one is the newest, and the wall of one word, or of those that a moon joins. */
export async function loader({ params: { what, of }, url }: Route.LoaderArgs) {
  if (of === undefined) {
    if (what === "now") return Response.json(await readGround(), { headers: { "Cache-Control": "no-store" } });
    if (what === "only") return only(url.searchParams);
    const file = wordPlanet.read(what);
    return file ? new Response(new Uint8Array(file), { headers: { ...PLANET_HEADERS, "Content-Type": "application/octet-stream" } }) : gone();
  }
  // A page that has been open since before would put other games' names below its covers.
  const map = url.searchParams.get("map");
  if (map !== null && !(await planet.isNumberedLike(map))) return other();
  const words = [...new Set(of.split(","))];
  const wall = what === "wall" && words.length <= TOGETHER ? await wordPlanet.wall(words, await gamesAmong(url.searchParams)) : null;
  if (!wall) return gone();
  const cards = new Map((await cardsOf(sql, wall.map(({ id }) => id))).map((card) => [card.id, card]));
  const games = wall.flatMap(({ id, place, color }): WallGame[] => {
    const card = cards.get(id);
    if (!card) return [];
    const { name, slug, coverImageId, releaseYear, scoreState, combined, critics, players } = card;
    return [{ id, name, slug, coverImageId, releaseYear, scoreState, combined, critics, players, place, color }];
  });
  return Response.json(games, { headers: { "Cache-Control": "public, max-age=600" } });
}

/** The same planet with only the games on it that Platform, Year and With whom leave. */
async function only(params: URLSearchParams): Promise<Response> {
  const map = params.get("map");
  if (map === null || !(await planet.isNumberedLike(map))) return other();
  const file = await fileAmong(params, map);
  return file ? new Response(new Uint8Array(file), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=600" } }) : gone();
}

const other = () => new Response(null, { status: OTHER_MAP, headers: { "Cache-Control": "no-store" } });
const gone = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
