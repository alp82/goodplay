import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import type { Database } from "../../core/db/client.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { judgedAs } from "./judged.server.ts";

export interface NamedGame {
  id: number;
  name: string;
  releaseYear: number | null;
  coverImageId: string | null;
  /** It has a fingerprint, so it can be compared with others. */
  known: boolean;
}

const MOST_TEXT = 100;
const SHORTEST = 2;
const MOST_GAMES = 5;
/** Games without a fingerprint can't be searched by yet. A few still show, so that nobody thinks they are missing. */
const UNKNOWN_GAMES = 2;

/** The games that somebody could mean with a few letters of a name, those with a fingerprint first. */
export async function gamesNamed(sql: Database, typed: string): Promise<{ text: string; games: NamedGame[] }> {
  const text = typed.trim().slice(0, MOST_TEXT);
  if (text.length < SHORTEST) return { text, games: [] };
  const [found, feel] = await Promise.all([findGames(sql, readCatalogQuery(new URLSearchParams({ q: text }))), readFeel(sql)]);
  const judged = await judgedAs(sql, found.games.map(({ id }) => id));
  const games = found.games
    .map(({ id, name, releaseYear, coverImageId }) => ({ id, name, releaseYear, coverImageId, known: feel?.prints.row.has(judged(id)) ?? false }))
    .toSorted((a, b) => Number(b.known) - Number(a.known))
    .filter((game, index) => game.known || index < UNKNOWN_GAMES)
    .slice(0, MOST_GAMES);
  return { text, games };
}
