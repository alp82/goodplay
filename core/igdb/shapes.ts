/** What it takes to choose the wide picture for a game's page. */
export const SCENE_FIELDS = [
  "artworks.image_id", "artworks.width", "artworks.height", "artworks.animated", "artworks.image_type", "artworks.artwork_type",
  "screenshots.image_id", "screenshots.width", "screenshots.height", "screenshots.animated",
].join(",");

/** What we ask IGDB for in one request per page of games, with related rows expanded in place. */
export const GAME_FIELDS = [
  "name", "slug", "url", "summary", "checksum", "updated_at",
  "game_type", "game_status", "version_parent", "version_title", "parent_game",
  "first_release_date", "hypes",
  "rating", "rating_count", "aggregated_rating", "aggregated_rating_count",
  "genres", "themes", "keywords", "game_modes", "player_perspectives",
  "platforms", "collections", "franchise", "franchises", "similar_games",
  "dlcs", "expansions", "standalone_expansions", "expanded_games", "bundles",
  "remakes", "remasters", "ports", "forks",
  "cover.image_id", "cover.width", "cover.height",
  "alternative_names.name", "alternative_names.comment",
  "game_localizations.name",
  "involved_companies.company", "involved_companies.developer", "involved_companies.publisher",
  "involved_companies.porting", "involved_companies.supporting",
  "release_dates.date", "release_dates.date_format", "release_dates.human",
  "release_dates.y", "release_dates.m",
  "release_dates.platform", "release_dates.release_region", "release_dates.status",
  "external_games.uid", "external_games.url", "external_games.external_game_source", "external_games.platform",
  "websites.url", "websites.type", "websites.trusted",
  "multiplayer_modes.platform", "multiplayer_modes.splitscreen", "multiplayer_modes.lancoop",
  "multiplayer_modes.offlinecoop", "multiplayer_modes.offlinecoopmax", "multiplayer_modes.offlinemax",
  "multiplayer_modes.onlinecoop", "multiplayer_modes.onlinecoopmax", "multiplayer_modes.onlinemax",
  "language_supports.language", "language_supports.language_support_type",
  "age_ratings.rating_category",
  "videos.name", "videos.video_id",
  SCENE_FIELDS,
].join(",");

/** The little that a roll call asks about each game. */
export const ROLL_CALL_FIELDS = ["checksum", "url", "hypes", "rating", "rating_count", "aggregated_rating", "aggregated_rating_count"].join(",");

/** The lists of related games that are kept in `game_links`, with the kind they are stored as. */
export const LINK_FIELDS = {
  dlcs: "dlc",
  expansions: "expansion",
  standalone_expansions: "standalone-expansion",
  expanded_games: "expanded-game",
  bundles: "bundle",
  remakes: "remake",
  remasters: "remaster",
  ports: "port",
  forks: "fork",
} as const;

/** IGDB leaves a field out when it has no value, so everything but the id can be missing. */
export interface IgdbGame {
  id: number;
  name?: string;
  slug?: string;
  url?: string;
  summary?: string;
  checksum?: string;
  updated_at?: number;
  game_type?: number;
  game_status?: number;
  version_parent?: number;
  version_title?: string;
  parent_game?: number;
  first_release_date?: number;
  hypes?: number;
  rating?: number;
  rating_count?: number;
  aggregated_rating?: number;
  aggregated_rating_count?: number;
  genres?: number[];
  themes?: number[];
  keywords?: number[];
  game_modes?: number[];
  player_perspectives?: number[];
  platforms?: number[];
  collections?: number[];
  franchise?: number;
  franchises?: number[];
  similar_games?: number[];
  dlcs?: number[];
  expansions?: number[];
  standalone_expansions?: number[];
  expanded_games?: number[];
  bundles?: number[];
  remakes?: number[];
  remasters?: number[];
  ports?: number[];
  forks?: number[];
  cover?: { id: number; image_id?: string; width?: number; height?: number };
  alternative_names?: { id: number; name?: string; comment?: string }[];
  game_localizations?: { id: number; name?: string }[];
  involved_companies?: {
    id: number;
    company?: number;
    developer?: boolean;
    publisher?: boolean;
    porting?: boolean;
    supporting?: boolean;
  }[];
  release_dates?: {
    id: number;
    date?: number;
    date_format?: number;
    human?: string;
    y?: number;
    m?: number;
    platform?: number;
    release_region?: number;
    status?: number;
  }[];
  external_games?: {
    id: number;
    uid?: string;
    url?: string;
    external_game_source?: number;
    platform?: number;
  }[];
  websites?: { id: number; url?: string; type?: number; trusted?: boolean }[];
  multiplayer_modes?: ({ id: number } & Multiplayer)[];
  language_supports?: { id: number; language?: number; language_support_type?: number }[];
  age_ratings?: { id: number; rating_category?: number }[];
  videos?: { id: number; name?: string; video_id?: string }[];
  artworks?: (IgdbPicture & { image_type?: number; artwork_type?: number })[];
  screenshots?: IgdbPicture[];
}

/** How many can play with or against each other on one platform. "Offline" is on one screen, or side by side with handhelds or a network. */
export interface Multiplayer {
  platform?: number;
  splitscreen?: boolean;
  lancoop?: boolean;
  offlinecoop?: boolean;
  offlinecoopmax?: number;
  offlinemax?: number;
  onlinecoop?: boolean;
  onlinecoopmax?: number;
  onlinemax?: number;
}

interface IgdbPicture {
  id: number;
  image_id?: string;
  width?: number;
  height?: number;
  animated?: boolean;
}

const EXPANDED_LISTS = [
  "alternative_names", "game_localizations", "involved_companies", "release_dates", "external_games", "websites",
  "artworks", "screenshots", "multiplayer_modes", "language_supports", "age_ratings", "videos",
] as const;

/**
 * Stops an import whose answers don't look as documented. Storing them anyway
 * would quietly empty every game's names, companies or dates.
 */
export function assertGameShape(game: IgdbGame): void {
  if (!Number.isInteger(game.id)) throw new Error("IGDB sent a game without an id.");
  if (game.cover !== undefined && typeof game.cover !== "object") {
    throw new Error(`IGDB game ${game.id}: cover is not expanded.`);
  }
  for (const field of EXPANDED_LISTS) {
    const list: unknown = game[field];
    if (list === undefined) continue;
    if (!Array.isArray(list) || list.some((entry) => typeof entry !== "object" || entry === null)) {
      throw new Error(`IGDB game ${game.id}: ${field} is not an expanded list.`);
    }
  }
}
