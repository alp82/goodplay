import { germanTitles, type GermanTitles } from "../core/catalog/german-titles.ts";
import { LANGUAGE } from "../core/language.ts";
import { sql } from "./database.server.ts";

/** What tells a game from everything else that has a name and a number. */
const isGame = (thing: object): thing is { id: number; name: string; matchedName?: string | null } =>
  "id" in thing && typeof thing.id === "number" && "name" in thing && typeof thing.name === "string" && ("slug" in thing || "coverImageId" in thing);

function renamed(thing: unknown, titles: GermanTitles["of"]): unknown {
  if (Array.isArray(thing)) return thing.map((one) => renamed(one, titles));
  if (thing === null || typeof thing !== "object" || Object.getPrototypeOf(thing) !== Object.prototype) return thing;
  const own = Object.fromEntries(Object.entries(thing).map(([key, value]) => [key, typeof value === "object" ? renamed(value, titles) : value]));
  const title = isGame(thing) ? titles.get(thing.id) : undefined;
  if (title === undefined || !isGame(thing)) return own;
  // Whoever typed the other name reads that it was found by it.
  return { ...own, name: title, ...(thing.matchedName === null && { matchedName: thing.name }) };
}

/**
 * Gives every game in an answer the title that it has in German, on a German
 * page. Whatever a page or a script gets goes through here last, because the
 * searches compare what games are called with their own names.
 */
export async function inOwnTitles<Answer>(answer: Answer): Promise<Answer> {
  return LANGUAGE === "de" ? (renamed(answer, (await germanTitles(sql)).of) as Answer) : answer;
}

/** The same for a game that is only a name in a sentence. */
export async function titleCalled(name: string): Promise<string> {
  return LANGUAGE === "de" ? ((await germanTitles(sql)).byName.get(name) ?? name) : name;
}
