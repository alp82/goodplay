import type { Fragment, Queryable } from "../db/client.ts";

const ROMAN = /* @__PURE__ */ new Map(/* @__PURE__ */ Object.entries({
  ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9",
  xi: "11", xii: "12", xiii: "13", xiv: "14", xv: "15", xvi: "16", xvii: "17", xviii: "18", xix: "19", xx: "20",
}));

/**
 * The form in which names are stored for search and queries are looked up:
 * lower case, no accents or punctuation, "II" as "2", "&" as "and".
 * A lone "I" or "X" stays a letter: both are names more often than numbers.
 */
export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    // Latin accents only. Stripping every mark would change Japanese letters.
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .map((word) => ROMAN.get(word) ?? word)
    .join(" ");
}

/** "The Witcher" sorts under W. */
export function sortName(name: string): string {
  const normalized = normalizeName(name);
  return normalized.replace(/^(the|a|an) (?=.)/, "") || name.toLowerCase();
}

/** The path of a game's page. The number finds the game, the words are for people. */
export function gamePath(game: { id: number; slug: string }): string {
  return `/game/${game.id}-${game.slug}`;
}

export function gameIdFromPath(segment: string): number | null {
  const match = /^(\d{1,9})(?:-|$)/.exec(segment);
  return match ? Number(match[1]) : null;
}

/**
 * IGDB also keeps the names of a game's program files among its alternative
 * names, to recognize what runs on a computer. Nobody calls a game that.
 */
export const isProgramFile = (sql: Queryable): Fragment => sql`(a.name ilike '%.exe' or a.comment ilike '%executable%')`;
