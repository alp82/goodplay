import { cardsOf, type GameCard } from "../../core/catalog/search.ts";
import { sql } from "../database.server.ts";
import { wordPlanet } from "../word-planet.server.ts";

/** A game on the wall of a word: what its cover needs, and what stands below it. */
export type WallGame = Pick<GameCard, "id" | "name" | "slug" | "coverImageId" | "releaseYear" | "scoreState" | "combined" | "critics" | "players"> & { place: number | null; color: number };

/** So many words can be one moon. */
const TOGETHER = 3;

/** The games of a word, or those that some have in common, with everything that stands on their wall. `only` keeps to certain games. Null when there is no such wall. */
export async function readWall(words: string[], only: ReadonlySet<number> | null): Promise<WallGame[] | null> {
  const wall = words.length <= TOGETHER ? await wordPlanet.wall(words, only) : null;
  if (!wall) return null;
  const cards = new Map((await cardsOf(sql, wall.map(({ id }) => id))).map((card) => [card.id, card]));
  return wall.flatMap(({ id, place, color }): WallGame[] => {
    const card = cards.get(id);
    if (!card) return [];
    const { name, slug, coverImageId, releaseYear, scoreState, combined, critics, players } = card;
    return [{ id, name, slug, coverImageId, releaseYear, scoreState, combined, critics, players, place, color }];
  });
}
