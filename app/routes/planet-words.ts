import { cardsOf } from "../../core/catalog/search.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { PLANET_HEADERS } from "../../core/planet/sheets.ts";
import { sql } from "../database.server";
import { wordPlanet } from "../word-planet.server";
import type { Route } from "./+types/planet-words";

/** A game on the wall of a word: what its cover needs, and what stands below it. */
export type WallGame = Pick<GameCard, "id" | "name" | "slug" | "coverImageId" | "releaseYear" | "scoreState" | "combined" | "critics" | "players"> & { place: number | null; color: number };

/** So many words can be one moon. */
const TOGETHER = 3;

/** What the planet of words asks for: the file that it begins with, and the wall of one word, or of those that a moon joins. */
export async function loader({ params: { what, of } }: Route.LoaderArgs) {
  if (of === undefined) {
    const file = wordPlanet.read(what);
    return file ? new Response(new Uint8Array(file), { headers: { ...PLANET_HEADERS, "Content-Type": "application/octet-stream" } }) : gone();
  }
  const words = [...new Set(of.split(","))];
  const wall = what === "wall" && words.length <= TOGETHER ? await wordPlanet.wall(...words) : null;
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

const gone = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
