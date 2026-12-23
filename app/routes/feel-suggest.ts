import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { findAspects, understand } from "../../core/feel/index.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { sql } from "../database.server";
import type { Route } from "./+types/feel-suggest";

const MOST_GAMES = 5;
/** Games without a fingerprint can't be searched by yet. A few still show, so that nobody thinks they are missing. */
const UNKNOWN_GAMES = 2;

/** What the words that somebody types could mean: games, aspects, and a whole sentence. */
export async function loader({ url }: Route.LoaderArgs) {
  const text = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (text.length < 2) return { games: [], aspects: [], sentence: null };
  const name = text.replace(/^(?:something |games? )?like /i, "");
  const [found, aspects, whole, feel, families] = await Promise.all([
    findGames(sql, readCatalogQuery(new URLSearchParams({ q: name }))),
    findAspects(sql, text, { count: 5 }),
    /[\s,]/.test(text) ? understand(sql, text) : null,
    readFeel(sql),
    sql<{ id: number; judged: number }[]>`select game_id as id, judged_game_id as judged from fingerprint_families`,
  ]);
  const judged = new Map(families.map((family) => [family.id, family.judged]));
  const games = found.games
    .map(({ id, name, releaseYear, coverImageId }) => ({ id, name, releaseYear, coverImageId, known: feel?.prints.row.has(judged.get(id) ?? id) ?? false }))
    .toSorted((a, b) => Number(b.known) - Number(a.known))
    .filter((game, index) => game.known || index < UNKNOWN_GAMES)
    .slice(0, MOST_GAMES);
  const parts = whole ? whole.like.length + whole.more.length + whole.less.length + whole.never.length : 0;
  return {
    games,
    aspects: aspects.map(({ address, label, within }) => ({ address, label, within })),
    sentence: whole && parts > 1 && whole.left.length === 0
      ? { like: whole.like.map(({ id, name }) => ({ id, name })), more: whole.more.map(({ address, label }) => ({ address, label })), less: whole.less.map(({ address, label }) => ({ address, label })), never: whole.never.map(({ address, label }) => ({ address, label })) }
      : null,
  };
}
