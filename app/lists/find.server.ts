import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { sql } from "../database.server";
import { inOwnTitles } from "../titles.server.ts";

// Lists can contain any catalog game, including those without a fingerprint.
export async function listGames(text: unknown, page: unknown) {
  const q = typeof text === "string" ? text.trim().slice(0, 100) : "";
  const query = readCatalogQuery(new URLSearchParams({ q, page: String(typeof page === "number" ? page : 1) }));
  if (query.text.length < 2) return { games: [], pages: 0, total: 0, more: false };
  const found = await findGames(sql, query);
  const games = found.games.map(({ id, name, releaseYear, coverImageId }) => ({ id, name, releaseYear, coverImageId }));
  return { games: await inOwnTitles(games), pages: found.pageCount, total: found.total, more: found.hasMoreThanTotal };
}
