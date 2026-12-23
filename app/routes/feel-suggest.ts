import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { type FoundAspect, findAspects, understand, type Understood } from "../../core/feel/index.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { sql } from "../database.server";
import { judgedAs } from "../feel/judged.server.ts";
import type { Amount } from "../feel/query.ts";
import type { Route } from "./+types/feel-suggest";

const MOST_GAMES = 5;
/** Games without a fingerprint can't be searched by yet. A few still show, so that nobody thinks they are missing. */
const UNKNOWN_GAMES = 2;

/** What the words that somebody types could mean: games, aspects, and a whole sentence. */
export async function loader({ url }: Route.LoaderArgs) {
  const text = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (text.length < 2) return { text, games: [], aspects: [], sentence: null };
  const gameName = text.replace(/^(?:something |games? )?like /i, "");
  const [found, aspects, whole, feel] = await Promise.all([
    findGames(sql, readCatalogQuery(new URLSearchParams({ q: gameName }))),
    findAspects(sql, text, { count: 5 }),
    /[\s,]/.test(text) ? understand(sql, text) : null,
    readFeel(sql),
  ]);
  const judged = await judgedAs(sql, found.games.map(({ id }) => id));
  const games = found.games
    .map(({ id, name, releaseYear, coverImageId }) => ({ id, name, releaseYear, coverImageId, known: feel?.prints.row.has(judged(id)) ?? false }))
    .toSorted((a, b) => Number(b.known) - Number(a.known))
    .filter((game, index) => game.known || index < UNKNOWN_GAMES)
    .slice(0, MOST_GAMES);
  return {
    text,
    games,
    aspects: aspects.map(({ address, label, within, matched, turn }) => ({ address, label, within, matched, turn })),
    sentence: whole && whole.left.length === 0 ? inOneSentence(whole) : null,
  };
}

/** Only for more than one thing. A single one stands among the others. */
function inOneSentence({ like, more, less, never }: Understood) {
  if (like.length + more.length + less.length + never.length < 2) return null;
  const wish = (amount: Amount) => ({ address, label }: FoundAspect) => ({ key: address, label: label.toLowerCase(), amount });
  return {
    like: like.map(({ id, name }) => ({ id, name })),
    wishes: [
      ...more.map((aspect) => wish(aspect.degree === "lots" ? "lots" : "more")(aspect)),
      ...less.map(wish("less")),
      ...never.map(wish("never")),
    ],
  };
}
