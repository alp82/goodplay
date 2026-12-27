import type { IgdbGame, Multiplayer } from "../core/igdb/shapes.ts";
import type { MadeUpShopItem, MadeUpTotals } from "./fake-steam.ts";
import { IgdbTables } from "./tables.ts";
import { putVocabulary, slugOf } from "./vocabulary.ts";

/** Steam app ids far above any real one. */
const FIRST_MADE_UP_APP = 4_000_000_000;
export const madeUpAppId = (gameId: number): string => String(FIRST_MADE_UP_APP + gameId);

const KEYWORDS = [
  "falconry", "lighthouse", "time loop", "beekeeping", "portals", "deck building", "submarine", "knitting",
  "grappling hook", "permadeath", "crafting", "dragons", "kart", "gravity", "detective", "farming", "airship",
  "e3 2031", "british accent", "deckbuilding",
];
const COMPANIES = ["Quillfern Studio", "Brasswick Interactive", "Mossgate Games", "Umberlight", "Nine Kettles"];
const SERIES = ["Ashfall Keep", "Tidelock", "Kart Kobolds"];
const FRANCHISES = ["Ashfall"];

interface Sketch extends Omit<IgdbGame, "genres" | "themes" | "keywords" | "involved_companies" | "release_dates" | "collections" | "multiplayer_modes" | "language_supports" | "age_ratings"> {
  name: string;
  genres?: number[];
  themes?: number[];
  keywords?: string[];
  developer?: string;
  publisher?: string;
  series?: string;
  /** "2024-05-17", "2024-05", "2024-Q3", "2024" or "TBD". */
  released?: string | string[];
  /** When early access began, in the same form. */
  early?: string;
  /** [average, count] */
  critics?: [number, number];
  players?: [number, number];
  steam?: boolean;
  /** How many can play, as IGDB writes it, with every "no" and 0 that it adds. */
  multiplayer?: Multiplayer[];
  /** Language, and 1 for voices, 2 for subtitles or 3 for menus. */
  languages?: [language: number, support: number][];
  ages?: number[];
}

/** Every game here is invented, and so is every number about it. */
const GAMES: Sketch[] = [
  {
    id: 1, name: "Ashfall Keep", summary: "Hold a mountain fortress through one long winter, with a falcon as your only scout.",
    genres: [12, 15], themes: [17, 21], keywords: ["falconry", "crafting", "dragons"], player_perspectives: [3], game_modes: [1],
    developer: "Quillfern Studio", publisher: "Brasswick Interactive", series: "Ashfall Keep", franchise: 1,
    platforms: [6, 48, 49], released: ["2018-10-04", "2019-03"], critics: [84.2, 31], players: [86.5, 912], steam: true, hypes: 40,
    alternative_names: [{ id: 1, name: "AFK", comment: "Acronym" }, { id: 2, name: "灰の砦", comment: "Japanese title" }],
    websites: [{ id: 1, url: "https://example.com/ashfall-keep", type: 1, trusted: true }],
    similar_games: [2, 9, 10], dlcs: [4],
  },
  {
    id: 2, name: "Ashfall Keep II: The Thaw", summary: "Spring comes, and with it everything the snow was hiding.",
    genres: [12, 15], themes: [17, 21], keywords: ["falconry", "crafting", "dragons"], player_perspectives: [3], game_modes: [1, 3],
    developer: "Quillfern Studio", publisher: "Brasswick Interactive", series: "Ashfall Keep", franchise: 1,
    platforms: [6, 167, 169], released: "2023-02-21", critics: [91.4, 54], players: [89.1, 1540], steam: true, hypes: 130,
    alternative_names: [{ id: 3, name: "Ashfall Keep 2", comment: "Alternative spelling" }], similar_games: [1, 10],
  },
  {
    id: 3, name: "Ashfall Keep: Winter Edition", version_parent: 1, version_title: "Winter Edition", genres: [12, 15],
    platforms: [6, 48], released: "2019-11-12", players: [88, 14],
  },
  {
    id: 4, name: "Ashfall Keep: The Hollow Crown", game_type: 1, parent_game: 1, genres: [12, 15], platforms: [6, 48, 49],
    released: "2019-06-18", players: [79, 33], steam: true,
  },
  {
    // An add-on of the edition above, two steps away from the main game.
    id: 5, name: "Winter Edition Soundtrack Pack", game_type: 13, parent_game: 3, platforms: [6], released: "2019-11-12",
  },
  {
    id: 6, name: "Ashfall Keep Remastered", game_type: 9, parent_game: 1, genres: [12, 15], themes: [17, 21],
    keywords: ["falconry", "crafting", "dragons"], player_perspectives: [3], developer: "Quillfern Studio",
    series: "Ashfall Keep", franchise: 1, platforms: [130, 167], released: "2026-Q3", critics: [80, 2], players: [83, 41],
  },
  {
    id: 7, name: "Ashfall Tactics", genres: [16, 24], themes: [17, 39], keywords: ["falconry", "permadeath"],
    player_perspectives: [3], developer: "Mossgate Games", franchise: 1, series: "Ashfall Keep", platforms: [33, 130],
    released: "2021", critics: [77.5, 12], players: [80.4, 95],
  },
  {
    id: 8, name: "Ashfall Chronicle", game_type: 3, genres: [12], platforms: [6], released: "2024-01-09",
    critics: [88, 6], players: [90, 55], franchise: 1, series: "Ashfall Keep",
  },
  {
    id: 9, name: "The Falconer's Debt", summary: "A small game about one bird, one valley and what you owe your neighbours.",
    genres: [31, 32], themes: [17, 31], keywords: ["falconry"], player_perspectives: [2], game_modes: [1],
    developer: "Nine Kettles", platforms: [6, 14, 3], released: "2022-09-30", players: [91.7, 310], steam: true,
  },
  {
    id: 10, name: "Skerry Light", summary: "Keep the lamp burning. Do not answer the radio.",
    alternative_names: [{ id: 5, name: "keepthelamp.exe", comment: "Windows Executable" }],
    genres: [31, 9], themes: [19, 43], keywords: ["lighthouse", "time loop"], player_perspectives: [1], game_modes: [1],
    developer: "Umberlight", platforms: [6, 48, 130], released: "2020-10-27", critics: [82.8, 24], players: [81, 455], steam: true,
  },
  {
    id: 11, name: "Lamp Black", genres: [31], themes: [19], keywords: ["lighthouse"], player_perspectives: [1],
    developer: "Umberlight", platforms: [6], released: "2017-05-02", critics: [64, 9], players: [66.3, 78], steam: true,
  },
  {
    id: 12, name: "Tidelock", genres: [13, 31], themes: [18, 21], keywords: ["submarine", "crafting"], player_perspectives: [1],
    game_modes: [1, 3], developer: "Brasswick Interactive", series: "Tidelock", platforms: [6, 49], released: "2016-08-11",
    critics: [78.9, 19], players: [84.6, 620], steam: true,
  },
  {
    id: 13, name: "Tidelock: Below Zero Hour", genres: [13, 31], themes: [18, 21], keywords: ["submarine", "crafting"],
    player_perspectives: [1], developer: "Brasswick Interactive", series: "Tidelock", platforms: [6, 48, 49],
    released: "2019-01-22", critics: [73, 15], players: [77.2, 233], steam: true,
  },
  {
    id: 14, name: "Tidelock III", genres: [13, 31], themes: [18, 21], keywords: ["submarine", "crafting"],
    player_perspectives: [1], developer: "Brasswick Interactive", series: "Tidelock", platforms: [6, 167, 169],
    released: "2022-04", critics: [69.5, 28], players: [61.1, 540], steam: true,
  },
  {
    id: 15, name: "Pressure Hull", genres: [13], themes: [18, 20], keywords: ["submarine", "permadeath"], player_perspectives: [1],
    developer: "Nine Kettles", platforms: [6, 3], early: "2021-07-15", players: [72, 6], steam: true,
  },
  {
    id: 16, name: "Kart Kobolds", genres: [10, 33], themes: [1, 27, 35], keywords: ["kart", "dragons"], player_perspectives: [2],
    game_modes: [1, 2, 4], developer: "Mossgate Games", series: "Kart Kobolds", platforms: [130], released: "2017-04-28",
    multiplayer: [{ platform: 130, splitscreen: true, offlinecoop: false, offlinecoopmax: 0, offlinemax: 4, onlinecoop: false, onlinecoopmax: 0, onlinemax: 12 }],
    languages: [[7, 3], [16, 1], [16, 3], [21, 3]], ages: [3, 8, 18],
    critics: [89, 40], players: [87.8, 800],
  },
  {
    id: 17, name: "Kart Kobolds Deluxe", version_parent: 16, version_title: "Deluxe", genres: [10, 33], platforms: [130],
    released: "2019-04-26", players: [90, 120],
  },
  {
    id: 18, name: "Kart Kobolds 2", genres: [10, 33], themes: [1, 27, 35], keywords: ["kart", "gravity"], player_perspectives: [2],
    game_modes: [1, 2, 4], developer: "Mossgate Games", series: "Kart Kobolds", platforms: [130], released: "2027",
    hypes: 260,
  },
  {
    id: 19, name: "Hexagonal Bees", genres: [9, 32], themes: [35], keywords: ["beekeeping"], player_perspectives: [3],
    developer: "Nine Kettles", platforms: [34, 39], released: "2015-03-19",
  },
  {
    id: 20, name: "Smoker & Veil", genres: [13, 32], themes: [28], keywords: ["beekeeping", "farming"], player_perspectives: [3],
    developer: "Nine Kettles", platforms: [6, 130], released: "2024-06-06", critics: [81, 5], players: [85, 9], steam: true,
  },
  {
    id: 21, name: "Pocket Apiary", genres: [13], keywords: ["beekeeping"], platforms: [39], released: "2012-12",
    players: [58, 3],
  },
  {
    id: 22, name: "Two Doors Down", summary: "Every door in the house opens onto the wrong room.",
    genres: [9], themes: [18, 27], keywords: ["portals", "gravity"], player_perspectives: [1], game_modes: [1, 3],
    developer: "Umberlight", platforms: [6, 14, 3, 48], released: "2014-04-08", critics: [94.1, 47], players: [92.6, 2210], steam: true,
    multiplayer: [{ splitscreen: true, lancoop: false, offlinecoop: true, offlinecoopmax: 2, offlinemax: 0, onlinecoop: true, onlinecoopmax: 2, onlinemax: 0 }],
    languages: [[7, 1], [7, 2], [7, 3], [27, 2], [27, 3], [12, 3]], ages: [5, 10, 20],
    alternative_names: [{ id: 4, name: "2DD", comment: "Acronym" }],
  },
  {
    id: 23, name: "Orthogonal", genres: [9, 32], themes: [18], keywords: ["portals", "gravity"], player_perspectives: [1],
    developer: "Quillfern Studio", platforms: [6], early: "2014-06-10", released: "2016-02-02", critics: [79, 11], players: [83.4, 187], steam: true,
  },
  {
    id: 24, name: "Bluff & Bastion", genres: [15, 35], themes: [17], keywords: ["deck building", "permadeath", "dragons"],
    player_perspectives: [4], developer: "Mossgate Games", platforms: [6, 34, 39, 130], released: "2019-08-14",
    critics: [87.7, 22], players: [88.9, 1010], steam: true,
  },
  {
    id: 25, name: "Card Sharp Marsh", genres: [35], themes: [27], keywords: ["deckbuilding"], player_perspectives: [4],
    developer: "Nine Kettles", platforms: [6], released: "2023-10-10", players: [74.5, 28], steam: true,
  },
  {
    id: 26, name: "Purl Harbour", genres: [9, 32], themes: [35], keywords: ["knitting", "british accent"], player_perspectives: [4],
    platforms: [130], released: "2020-02-14", critics: [71, 4],
  },
  {
    id: 27, name: "Zeppelin Weather", genres: [13, 15], themes: [22, 28], keywords: ["airship", "british accent"], player_perspectives: [3],
    developer: "Brasswick Interactive", platforms: [6], released: "1998-11-20", critics: [76, 8], players: [82, 61],
  },
  {
    id: 28, name: "Inspector Grebe", genres: [2, 31], themes: [43, 27], keywords: ["detective"], player_perspectives: [2],
    developer: "Umberlight", platforms: [6, 7], released: "1996-10-01", critics: [70, 3], players: [84, 45],
  },
  {
    id: 29, name: "Inspector Grebe and the Émigré's Clock", genres: [2, 31], themes: [43, 27], keywords: ["detective", "time loop"],
    player_perspectives: [2], developer: "Umberlight", platforms: [6], released: "1999-Q4", players: [79, 17],
  },
  {
    id: 30, name: "Hookline", genres: [8, 33], themes: [1], keywords: ["grappling hook"], player_perspectives: [4],
    developer: "Quillfern Studio", platforms: [19], released: "1993-07-23", players: [80.5, 66],
  },
  {
    id: 31, name: "Untitled Lantern Project", genres: [31], keywords: ["lighthouse"], released: "TBD", platforms: [6], hypes: 12,
  },
  {
    id: 32, name: "Marrow Deep", game_status: 6, genres: [5], themes: [19], keywords: ["submarine"], platforms: [6], released: "TBD",
  },
  {
    id: 33, name: "Velvet Hours", genres: [34], themes: [42, 44], platforms: [6], released: "2021-02-13", players: [70, 22],
  },
  { id: 34, name: "Nothing Known" },
  { id: 35, name: "Brick Drop 40", platforms: [33], released: "1991" },
  { id: 36, name: "Moth Garden", platforms: [33], released: "1992-05", players: [76, 25] },
  { id: 37, name: "Darker Nights", game_type: 5, parent_game: 10, genres: [31, 9], themes: [19], keywords: ["lighthouse"], released: "2022-04-01" },
  // Beyond the first window of 500 ids, and with a gap before the last one.
  {
    id: 501, name: "Gull's Errand", genres: [31, 32], themes: [27], keywords: ["lighthouse", "falconry"], player_perspectives: [2],
    developer: "Nine Kettles", platforms: [6, 130], released: "2025-03-27", critics: [83.3, 16], players: [86, 140], steam: true,
  },
  {
    id: 1203, name: "Soil & Circuit", genres: [13, 15], themes: [18, 33], keywords: ["farming", "crafting"], player_perspectives: [3],
    developer: "Mossgate Games", platforms: [6, 14], released: "2026-11-05", critics: [75.6, 10], players: [78, 52], steam: true,
  },
];

/** The made-up catalog in IGDB's form. `now` is the change date of every row, in Unix seconds. */
export function madeUpCatalog(now: number): IgdbTables {
  const tables = new IgdbTables(now);
  putVocabulary(tables);
  const list = (endpoint: string, names: string[]) =>
    names.forEach((name, index) => {
      tables.put(endpoint, {
        id: index + 1,
        name,
        slug: slugOf(name),
        url: `https://example.com/${endpoint}/${slugOf(name)}`,
      });
    });
  list("keywords", KEYWORDS);
  list("companies", COMPANIES);
  list("collections", SERIES);
  list("franchises", FRANCHISES);
  for (const sketch of GAMES) tables.putGame(completeGame(sketch));
  return tables;
}

/** Fills in a sketch the way IGDB would send the game. */
function completeGame(sketch: Sketch): IgdbGame {
  const { keywords, developer, publisher, series, released, early, critics, players, steam, multiplayer, languages, ages, ...given } = sketch;
  const releases = [
    ...(early ? [{ date: early, status: 3 }] : []),
    ...[released ?? []].flat().map((date) => ({ date, status: 6 })),
  ];
  const game: IgdbGame = {
    game_type: 0,
    slug: slugOf(sketch.name),
    url: `https://example.com/made-up-games/${slugOf(sketch.name)}`,
    checksum: `00000000-0000-4000-8000-${String(sketch.id).padStart(12, "0")}`,
    ...given,
  };
  if (keywords) game.keywords = keywords.map((keyword) => idIn(KEYWORDS, keyword));
  if (series) game.collections = [idIn(SERIES, series)];
  const companies = [
    ...(developer ? [{ company: idIn(COMPANIES, developer), developer: true, publisher: false }] : []),
    ...(publisher ? [{ company: idIn(COMPANIES, publisher), developer: false, publisher: true }] : []),
  ];
  if (companies.length > 0) {
    game.involved_companies = companies.map((company, index) => ({
      id: sketch.id * 10 + index, ...company, porting: false, supporting: false,
    }));
  }
  if (releases.length > 0) {
    game.release_dates = releases.map(({ date, status }, index) => ({
      id: sketch.id * 10 + index, ...releaseDate(date), platform: sketch.platforms?.[index] ?? 6, release_region: 8, status,
    }));
    const first = game.release_dates[0]!.date;
    if (first !== undefined) game.first_release_date = first;
  }
  if (multiplayer) game.multiplayer_modes = multiplayer.map((said, index) => ({ id: sketch.id * 10 + index, ...said }));
  if (languages) game.language_supports = languages.map(([language, support], index) => ({ id: sketch.id * 100 + index, language, language_support_type: support }));
  if (ages) game.age_ratings = ages.map((rating, index) => ({ id: sketch.id * 10 + index, rating_category: rating }));
  if (critics) [game.aggregated_rating, game.aggregated_rating_count] = critics;
  if (players) [game.rating, game.rating_count] = players;
  if (steam) {
    const uid = madeUpAppId(sketch.id);
    game.external_games = [
      { id: sketch.id, uid, url: `https://store.steampowered.com/app/${uid}`, external_game_source: 1, platform: 6 },
    ];
  }
  return game;
}

function idIn(names: string[], name: string): number {
  const index = names.indexOf(name);
  if (index < 0) throw new Error(`"${name}" is not in the made-up catalog.`);
  return index + 1;
}

/** IGDB sends the last moment of a vague date, which is why the format matters. */
function releaseDate(text: string) {
  const [, year, month, day, quarter] = /^(\d{4})(?:-(?:(\d{2})(?:-(\d{2}))?|Q([1-4])))?$/.exec(text) ?? [];
  if (!year) return { date_format: 7, human: "TBD" };
  const y = Number(year);
  if (day) return { date: Date.UTC(y, Number(month) - 1, Number(day)) / 1000, date_format: 0, y, m: Number(month), human: text };
  if (month) return { date: Date.UTC(y, Number(month), 0) / 1000, date_format: 1, y, m: Number(month), human: text };
  if (quarter) {
    return { date: Date.UTC(y, Number(quarter) * 3, 0) / 1000, date_format: 2 + Number(quarter), y, m: Number(quarter) * 3, human: text };
  }
  return { date: Date.UTC(y, 11, 31) / 1000, date_format: 2, y, m: 12, human: text };
}

/** Steam totals for the made-up catalog, by app id. */
export function madeUpSteamTotals(): Map<string, MadeUpTotals> {
  const totals = new Map<string, MadeUpTotals>();
  for (const game of GAMES) {
    if (!game.steam) continue;
    const votes = (game.players?.[1] ?? 1) * 14;
    const share = Math.min((game.players?.[0] ?? 70) + 6, 99) / 100;
    const reviews = (many: number, liked: number) => ({ positive: Math.round(many * liked), negative: Math.round(many * (1 - liked)) });
    // One in three has lost its players lately, and those on a Steam Deck are a little happier.
    totals.set(madeUpAppId(game.id), {
      ...reviews(votes, share),
      recent: reviews(votes / 20, game.id % 3 === 0 ? share / 2 : share),
      deck: reviews(votes / 40, Math.min(share + 0.03, 1)),
    });
  }
  return totals;
}

/** From which age Steam's shop says they are, by the number of the game. */
const SHOP_AGES: Record<number, string> = { 1: "16", 2: "12", 9: "0", 10: "16", 11: "18", 12: "6", 13: "6", 14: "12", 20: "0", 22: "18", 23: "6", 24: "12", 501: "0", 1203: "0" };

/** Steam's shop for the made-up catalog, by app id. It names no age for some, hides one, and describes one in English. */
export function madeUpSteamShop(): Map<string, MadeUpShopItem> {
  return new Map(GAMES.filter(({ id, steam }) => steam && id !== 25).map(({ id, summary }) => [
    madeUpAppId(id),
    { ...(SHOP_AGES[id] && { age: SHOP_AGES[id] }), ...(id === 1 && summary && { description: summary }) },
  ]));
}
