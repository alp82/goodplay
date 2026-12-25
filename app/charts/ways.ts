import { type CatalogQuery, catalogPath, withSide } from "../../core/catalog/query.ts";
import { HOME, SEARCH } from "../feel/path.ts";
import { wordPath } from "../word-planet/groups.ts";
import { CHARTS } from "./address.ts";

/** Which of the two planets somebody was on last. */
let last: "words" | "games" = "games";
export const notePlanet = (which: typeof last): void => void (last = which);

/** The planet of words has room for so many at once. */
const TOGETHER = 3;

/** From a planet to Charts. Everything that somebody has chosen goes along. */
export const chartsPath = (query: CatalogQuery): string => CHARTS.write({ ...query, sort: "best", page: 1 });

/** Back to the planet that somebody came from, with everything that they have chosen since. What only the other one can show leads there. */
export function planetPath(query: CatalogQuery): string {
  const { play, platform, from, to, words, feel, side } = query;
  const isForGlobe = query.text !== "" || query.genre !== null || query.theme !== null || query.score !== null || query.erotic || query.perhaps;
  const params = new URLSearchParams(feel ?? "");
  for (const [name, value] of Object.entries({ play, platform, from, to })) if (value !== null) params.set(name, String(value));
  const isSentence = feel !== null && words === null;
  if (last === "words" && !isForGlobe && (isSentence || (feel === null && (words ?? []).length <= TOGETHER))) {
    const path = isSentence ? SEARCH : words ? wordPath(words) : HOME;
    return withSide(params.size > 0 ? `${path}?${params}` : path, side);
  }
  return catalogPath({ ...query, sort: query.text ? "relevance" : "popular", page: 1 });
}
