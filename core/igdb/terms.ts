import { entryOf, type SourceId, sourceIds, SOURCES } from "../sources.ts";

/** An IGDB endpoint that is little more than ids and names, stored in `terms` under `kind`. */
export interface TermEndpoint {
  kind: string;
  endpoint: string;
  /** The field with the readable name, which differs per endpoint. */
  name: "name" | "type" | "status" | "format" | "region" | "rating";
  /** Whether rows have a slug and a page on igdb.com. */
  slug?: boolean;
  url?: boolean;
  /** Fields kept in `terms.details`. */
  details?: string[];
  /** An update reads only the changed rows of these. The others are small enough to read whole. */
  large?: boolean;
}

export const TERM_ENDPOINTS: TermEndpoint[] = [
  { kind: "game-type", endpoint: "game_types", name: "type" },
  { kind: "game-status", endpoint: "game_statuses", name: "status" },
  { kind: "date-format", endpoint: "date_formats", name: "format" },
  { kind: "release-region", endpoint: "release_date_regions", name: "region" },
  { kind: "release-status", endpoint: "release_date_statuses", name: "name" },
  { kind: "external-source", endpoint: "external_game_sources", name: "name" },
  { kind: "website-type", endpoint: "website_types", name: "type" },
  { kind: "platform-type", endpoint: "platform_types", name: "name" },
  { kind: "platform-family", endpoint: "platform_families", name: "name", slug: true },
  {
    kind: "platform",
    endpoint: "platforms",
    name: "name",
    slug: true,
    url: true,
    details: ["abbreviation", "generation", "platform_type", "platform_family"],
  },
  { kind: "genre", endpoint: "genres", name: "name", slug: true, url: true },
  { kind: "theme", endpoint: "themes", name: "name", slug: true, url: true },
  { kind: "mode", endpoint: "game_modes", name: "name", slug: true, url: true },
  { kind: "perspective", endpoint: "player_perspectives", name: "name", slug: true, url: true },
  { kind: "language", endpoint: "languages", name: "name", details: ["locale"] },
  { kind: "language-support", endpoint: "language_support_types", name: "name" },
  { kind: "age-board", endpoint: "age_rating_organizations", name: "name" },
  { kind: "age-rating", endpoint: "age_rating_categories", name: "rating", details: ["organization"] },
  { kind: "keyword", endpoint: "keywords", name: "name", slug: true, url: true, large: true },
  {
    kind: "company",
    endpoint: "companies",
    name: "name",
    slug: true,
    url: true,
    details: ["country", "parent"],
    large: true,
  },
  { kind: "series", endpoint: "collections", name: "name", slug: true, url: true, large: true },
  { kind: "franchise", endpoint: "franchises", name: "name", slug: true, url: true, large: true },
];

/**
 * Our word for a shop in `external_ids`, kept as the slug of its term. That of
 * a source is the source's id, by IGDB's number for it. For all other shops it is
 * made from the first name that we see, and stays when IGDB changes the name.
 */
export const SHOP_WORDS = new Map<number, SourceId>(sourceIds.flatMap((id) => {
  const { numberAtIgdb } = entryOf(id);
  return numberAtIgdb === undefined ? [] : [[numberAtIgdb, id]];
}));
/** Their ids come from elsewhere, so an answer of IGDB without them says nothing. */
export const UNKNOWN_TO_IGDB = sourceIds.filter((id) => entryOf(id).numberAtIgdb === undefined);
/** How IGDB should call each of our sources, for a check that their numbers still mean them. */
export const SHOP_NAMES = Object.fromEntries([...SHOP_WORDS].map(([number, id]) => [number, new RegExp(SOURCES[id].title, "i")]));

export function termFields(term: TermEndpoint): string {
  return [term.name, ...(term.slug ? ["slug"] : []), ...(term.url ? ["url"] : []), ...(term.details ?? [])].join(",");
}

/**
 * IGDB promises that these ids keep the values of its old enums
 * (https://api-docs.igdb.com/#migration-enums-to-tables).
 */
export const GAME_TYPE = {
  main: 0,
  dlc: 1,
  expansion: 2,
  bundle: 3,
  standaloneExpansion: 4,
  mod: 5,
  episode: 6,
  season: 7,
  remake: 8,
  remaster: 9,
  expandedGame: 10,
  port: 11,
  fork: 12,
  pack: 13,
  update: 14,
} as const;

export const GAME_STATUS = { alpha: 2, beta: 3, earlyAccess: 4, cancelled: 6, rumored: 7 } as const;

export const GAME_MODE = { alone: 1, multiplayer: 2, coop: 3, splitScreen: 4, mmo: 5, battleRoyale: 6 } as const;
export const LANGUAGE_SUPPORT = { voices: 1, subtitles: 2, interface: 3 } as const;
export const PLATFORM_TYPE = { console: 1, arcade: 2, portable: 5 } as const;
export const WII_U = 41;
/**
 * What somebody's own PC runs: Windows, Mac, Linux and DOS, games in a browser,
 * and headsets that hang on a PC. Old home computers such as the C64 are none.
 */
export const PC_PLATFORMS = [6, 14, 3, 13, 82, 161, 162, 163, 385];
export const GENRE = {
  fighting: 4, shooter: 5, platform: 8, puzzle: 9, racing: 10, realTimeStrategy: 11, sport: 14, strategy: 15,
  turnBasedStrategy: 16, tactical: 24, quiz: 26, cardsAndBoards: 35, moba: 36,
} as const;

/** IGDB marks erotic games with this theme and names the id in its documentation. */
export const EROTIC_THEME = 42;

/**
 * Keywords that only an erotic game has: "eroge", "nsfw", "nukige" and "high
 * sexual content". Some such games lack the theme. "adult", "nudity" and "sexual
 * content" won't do, because Grand Theft Auto and The Witcher have them too.
 */
export const EROTIC_KEYWORDS = [847, 2509, 24351, 24356];
