import { type CatalogQuery, looksFor } from "../core/catalog/query.ts";
import { LANGUAGE } from "../core/language.ts";
import { normalizeName } from "../core/catalog/names.ts";
import type { CatalogResult, GameCard } from "../core/catalog/search.ts";
import type { Computer } from "../core/computer/index.ts";
import { countAllForPc } from "./computer/count.server.ts";
import { onPlanet, planet } from "./planet.server.ts";
import { findWished } from "./wished.server.ts";

/** What "All games" shows for a query: the planet with what was found, and the first page of it as a list. With a computer it is a wish like the others: only what there is for one, and the best that runs well first. */
export async function readFound(query: CatalogQuery, request: Request, computer: Computer | null = null) {
  const isWanted = planet.shown !== null && (looksFor(query) || computer !== null);
  const wished = computer && query.sort === "popular" ? { ...query, sort: "best" as const } : query;
  const [{ placed, ...result }, all] = await Promise.all([
    findWished(wished, request, { computer, withPlaces: isWanted }),
    computer && !looksFor(query) ? countAllForPc() : null,
  ]);
  const named = isWanted && query.page === 1 ? namedWithoutPlace(query.text, result.games[0], placed) : null;
  // The wall shows only the year. The order of matches has already been decided.
  const games = result.games.map(({ releaseLabel: _label, typeId: _type, comesBehind: _behind, ...card }) => card);
  return {
    result: { ...result, games }, named, hasPlaces: !isWanted || placed.length > 0,
    left: all ?? { count: result.listed ?? result.total, isMore: result.listed === null && result.hasMoreThanTotal },
    planet: onPlanet(isWanted ? placed : null, computer !== null),
  };
}

/** What was typed is the name of a game that isn't on the planet. Whoever typed it shouldn't see only others there. */
function namedWithoutPlace(text: string, first: CatalogResult | undefined, placed: number[]): GameCard | null {
  const name = normalizeName(text);
  // On a German page its own name stands beside the title that it has there.
  const names = first && LANGUAGE === "de" && first.matchedName ? [first.name, first.matchedName] : [first?.name ?? ""];
  return first && placed.length > 0 && !placed.includes(first.id) && name !== "" && names.some((one) => normalizeName(one).includes(name)) ? first : null;
}
