import { cardsOf, catalogHint, type GameCard, turnsFor } from "../../core/catalog/search.ts";
import { type Computer, readNeeds, type Verdict } from "../../core/computer/index.ts";
import { sql } from "../database.server.ts";
import { inOwnTitles } from "../titles.server.ts";
import { wordPlanet } from "../word-planet.server.ts";

/** A game on the wall of a word: what its cover needs, and what stands below it. */
export type WallGame = Pick<GameCard, "id" | "name" | "slug" | "coverImageId" | "releaseYear" | "scoreState" | "combined" | "critics" | "players"> & { hint?: Verdict; place: number | null; color: number };

/** So many words can be one moon. */
const TOGETHER = 3;

/** The games of a word, or those that some have in common, with everything that stands on their wall. `only` keeps to certain games, and with a computer what runs well on it comes first. Null when there is no such wall. */
export async function readWall(words: string[], only: ReadonlySet<number> | null, computer: Computer | null = null): Promise<WallGame[] | null> {
  const wall = words.length <= TOGETHER ? await wordPlanet.wall(words, only, computer ? await turnsFor(sql, computer) : undefined) : null;
  if (!wall) return null;
  const needs = computer && (await readNeeds(sql));
  const cards = new Map((await inOwnTitles(await cardsOf(sql, wall.map(({ id }) => id)))).map((card) => [card.id, card]));
  return wall.flatMap(({ id, place, color }): WallGame[] => {
    const card = cards.get(id);
    if (!card) return [];
    const { name, slug, coverImageId, releaseYear, scoreState, combined, critics, players } = card;
    return [{ id, name, slug, coverImageId, releaseYear, scoreState, combined, critics, players, place, color, ...(computer && { hint: catalogHint(needs?.get(id), computer) }) }];
  });
}
