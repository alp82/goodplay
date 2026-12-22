import type { IgdbTables } from "./tables.ts";

/** A part of IGDB's vocabulary, under the ids its documentation or public pages give. */
const VOCABULARY: Record<string, { field: string; names: Record<number, string> }> = {
  game_types: {
    field: "type",
    names: {
      0: "Main Game", 1: "DLC", 2: "Expansion", 3: "Bundle", 4: "Standalone Expansion", 5: "Mod", 6: "Episode",
      7: "Season", 8: "Remake", 9: "Remaster", 10: "Expanded Game", 11: "Port", 12: "Fork", 13: "Pack / Addon", 14: "Update",
    },
  },
  game_statuses: {
    field: "status",
    names: {
      0: "Released", 2: "Alpha", 3: "Beta", 4: "Early Access", 5: "Offline", 6: "Cancelled", 7: "Rumored", 8: "Delisted",
    },
  },
  date_formats: {
    field: "format",
    names: { 0: "YYYYMMMMDD", 1: "YYYYMMMM", 2: "YYYY", 3: "YYYYQ1", 4: "YYYYQ2", 5: "YYYYQ3", 6: "YYYYQ4", 7: "TBD" },
  },
  release_date_regions: { field: "region", names: { 1: "europe", 2: "north_america", 5: "japan", 8: "worldwide" } },
  release_date_statuses: {
    field: "name",
    names: { 1: "Alpha", 2: "Beta", 3: "Early Access", 4: "Offline", 5: "Cancelled", 6: "Full Release", 34: "Advanced Access" },
  },
  external_game_sources: { field: "name", names: { 1: "Steam", 5: "GOG", 26: "Epic Games Store" } },
  website_types: { field: "type", names: { 1: "Official Website", 3: "Wikipedia", 13: "Steam" } },
  platform_types: {
    field: "name",
    names: { 1: "Console", 2: "Arcade", 3: "Platform", 4: "Operating_system", 5: "Portable_console", 6: "Computer" },
  },
  platform_families: { field: "name", names: { 1: "PlayStation", 2: "Xbox", 5: "Nintendo" } },
  genres: {
    field: "name",
    names: {
      2: "Point-and-click", 4: "Fighting", 5: "Shooter", 7: "Music", 8: "Platform", 9: "Puzzle", 10: "Racing",
      11: "Real Time Strategy (RTS)", 12: "Role-playing (RPG)", 13: "Simulator", 14: "Sport", 15: "Strategy",
      16: "Turn-based strategy (TBS)", 24: "Tactical", 25: "Hack and slash/Beat 'em up", 26: "Quiz/Trivia",
      30: "Pinball", 31: "Adventure", 32: "Indie", 33: "Arcade", 34: "Visual Novel", 35: "Card & Board Game", 36: "MOBA",
    },
  },
  themes: {
    field: "name",
    names: {
      1: "Action", 17: "Fantasy", 18: "Science fiction", 19: "Horror", 20: "Thriller", 21: "Survival",
      22: "Historical", 23: "Stealth", 27: "Comedy", 28: "Business", 31: "Drama", 32: "Non-fiction", 33: "Sandbox",
      34: "Educational", 35: "Kids", 38: "Open world", 39: "Warfare", 40: "Party",
      41: "4X (explore, expand, exploit, and exterminate)", 42: "Erotic", 43: "Mystery", 44: "Romance",
    },
  },
  game_modes: {
    field: "name",
    names: { 1: "Single player", 2: "Multiplayer", 3: "Co-operative", 4: "Split screen", 5: "Massively Multiplayer Online (MMO)" },
  },
  player_perspectives: {
    field: "name",
    names: {
      1: "First person", 2: "Third person", 3: "Bird view / Isometric", 4: "Side view", 5: "Text", 6: "Auditory",
      7: "Virtual Reality",
    },
  },
};

const PLATFORMS: [id: number, name: string, abbreviation: string, type: number, family?: number][] = [
  [3, "Linux", "Linux", 4],
  [6, "PC (Microsoft Windows)", "PC", 4],
  [7, "PlayStation", "PS1", 1, 1],
  [14, "Mac", "Mac", 4],
  [19, "Super Nintendo Entertainment System", "SNES", 1, 5],
  [33, "Game Boy", "Game Boy", 5, 5],
  [34, "Android", "Android", 4],
  [39, "iOS", "iOS", 4],
  [48, "PlayStation 4", "PS4", 1, 1],
  [49, "Xbox One", "XONE", 1, 2],
  [130, "Nintendo Switch", "Switch", 5, 5],
  [167, "PlayStation 5", "PS5", 1, 1],
  [169, "Xbox Series X|S", "Series X|S", 1, 2],
];

const WITH_PAGES = new Set(["genres", "themes", "game_modes", "player_perspectives", "platform_families"]);

export function putVocabulary(tables: IgdbTables): void {
  for (const [endpoint, { field, names }] of Object.entries(VOCABULARY)) {
    for (const [id, name] of Object.entries(names)) {
      const page = WITH_PAGES.has(endpoint) ? { slug: slugOf(name), url: `https://www.igdb.com/${endpoint}/${slugOf(name)}` } : {};
      tables.put(endpoint, { id: Number(id), [field]: name, ...page });
    }
  }
  for (const [id, name, abbreviation, type, family] of PLATFORMS) {
    tables.put("platforms", {
      id,
      name,
      slug: slugOf(name),
      url: `https://www.igdb.com/platforms/${slugOf(name)}`,
      abbreviation,
      platform_type: type,
      ...(family === undefined ? {} : { platform_family: family }),
    });
  }
}

export function vocabularyIds(endpoint: "genres" | "themes" | "player_perspectives" | "game_modes"): number[] {
  return Object.keys(VOCABULARY[endpoint]!.names).map(Number);
}

export function platformIds(): number[] {
  return PLATFORMS.map(([id]) => id);
}

export function slugOf(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
