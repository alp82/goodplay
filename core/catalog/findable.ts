import type { Database } from "../db/client.ts";
import type { GameCard } from "./search.ts";

/** One file for search engines can name 50,000 pages. A few of them are lists. */
const MOST = 49_000;

/**
 * Whether search engines should know a game's page. Without a score it says
 * only what IGDB says already, and 320,000 such pages would hide the others.
 * Whoever looks for one of those games here still finds it.
 */
export const isFindable = ({ critics, players }: Pick<GameCard, "critics" | "players">): boolean => critics !== null || players !== null;

/** All of those games, the best known first. Erotic ones are left out, as in every list. */
export function findableGames(sql: Database): Promise<Pick<GameCard, "id" | "slug">[]> {
  return sql<Pick<GameCard, "id" | "slug">[]>`
    select game_id as id, slug from catalog
    where (critics is not null or players is not null) and not erotic
    order by popularity desc, game_id limit ${MOST}`;
}
