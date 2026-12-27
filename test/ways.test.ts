import { beforeAll, describe, expect, test } from "vitest";
import { forReader, type Offered, readOffered } from "../core/catalog/reader.ts";
import { canPlay, playFilters, playsOf, readWays, rebuildWays, type WayToPlay, waysToPlay } from "../core/catalog/ways.ts";
import type { Multiplayer } from "../core/igdb/shapes.ts";
import { GAME_MODE, GENRE, PLATFORM_TYPE } from "../core/igdb/terms.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { madeUpDatabase } from "./support/database.ts";

const { alone, multiplayer: several, coop, splitScreen, mmo, battleRoyale } = GAME_MODE;
const { shooter, platform, racing, fighting } = GENRE;
const ADVENTURE = 31;
const [PC, PS4, HANDHELD, WII_U] = [6, 48, 33, 41];
const typeOf = (id: number) => ({ [PS4]: PLATFORM_TYPE.console, [WII_U]: PLATFORM_TYPE.console, [HANDHELD]: PLATFORM_TYPE.portable })[id];

/** "together screen 2", one line for each way. */
const read = (modes: number[], genres: number[], multiplayer: Multiplayer[] = [], platforms = [PS4]) =>
  waysToPlay({ modes, genres, multiplayer, platforms }, typeOf).map(({ way, place, players }) => [way, place, players].filter(Boolean).join(" "));

describe("how a game can be played", () => {
  test("a team and its opponents each have their own number", () => {
    const said = { offlinecoop: true, offlinecoopmax: 2, offlinemax: 4, onlinecoop: true, onlinecoopmax: 4, onlinemax: 16 };
    expect(read([alone, several, coop], [shooter], [said])).toEqual([
      "alone unknown", "together screen 2", "against screen 4", "together online 4", "against online 16",
    ]);
  });

  test("every platform's best counts, and a missing answer on one of them makes nobody an opponent", () => {
    expect(read([coop], [shooter], [{ platform: PS4, offlinecoop: true, offlinecoopmax: 4 }, { platform: PC, offlinemax: 2 }])).toEqual(["together screen 4"]);
  });

  test.each([
    ["a shooter", [shooter], "against screen 2"],
    ["a platformer, where they often take turns", [platform, shooter], "others screen 2"],
    ["a fighting game on platforms", [platform, fighting], "against screen 2"],
    ["an adventure", [ADVENTURE], "others screen 2"],
  ])("without a team, two in %s are read by the genre", (_, genres, expected) => {
    expect(read([several], genres, [{ offlinemax: 2 }])).toEqual([expected]);
  });

  test.each([
    ["handhelds side by side", [HANDHELD], {}, 2, "together room 2"],
    ["a handheld's game that a Wii U plays too", [HANDHELD, WII_U], {}, 2, "together room 2"],
    ["computers on a network", [PC], { lancoop: true }, 4, "together room 4"],
    ["one computer", [PC], {}, 4, "together screen 4"],
    ["more than fit on a screen", [PS4], { splitscreen: true }, 12, "together room 12"],
    ["a number that can't be right", [PS4], {}, 4096, "together room"],
  ])("offline means one screen, except for %s", (_, platforms, said, players, expected) => {
    expect(read([], [ADVENTURE], [{ offlinecoop: true, offlinecoopmax: players, ...said }], platforms)).toEqual([expected]);
  });

  test("the modes speak where there are no numbers, and claim no more than they say", () => {
    expect(read([alone, coop], [ADVENTURE])).toEqual(["alone unknown", "together unknown"]);
    expect(read([coop, splitScreen], [ADVENTURE])).toEqual(["together screen"]);
    expect(read([alone, several], [shooter])).toEqual(["alone unknown", "against unknown"]);
    expect(read([alone, several], [ADVENTURE])).toEqual(["alone unknown", "others unknown"]);
    expect(read([several, coop], [shooter])).toEqual(["together unknown"]);
    expect(read([several, coop], [racing])).toEqual(["together unknown", "against unknown"]);
    expect(read([], [shooter])).toEqual([]);
  });

  test("a battle royale and an online world say it in one word, with the number that is known", () => {
    expect(read([coop, battleRoyale], [platform], [{ onlinecoop: true, onlinecoopmax: 4, onlinemax: 60 }])).toEqual(["together online 4", "against online 60"]);
    expect(read([mmo], [ADVENTURE], [{ onlinemax: 1000 }])).toEqual(["crowd online 1000"]);
  });

  test("IGDB's 1 means nobody else", () => {
    expect(read([alone], [ADVENTURE], [{ offlinemax: 1, onlinemax: 1, onlinecoopmax: 1 }])).toEqual(["alone unknown"]);
  });
});

describe("for one reader", () => {
  const offered: Offered = {
    languages: [
      { name: "Chinese (Simplified)", locale: "zh-CN", voices: false, texts: true },
      { name: "English", locale: "en-US", voices: true, texts: true },
      { name: "English (UK)", locale: "en-GB", voices: false, texts: true },
      { name: "German", locale: "de-DE", voices: false, texts: true },
      { name: "Norwegian", locale: "nb-NO", voices: false, texts: true },
      { name: "Portuguese (Brazil)", locale: "pt-BR", voices: false, texts: true },
    ],
    ratings: [{ board: "PEGI", sign: "16", from: 16 }, { board: "ESRB", sign: "M", from: 17 }, { board: "CERO", sign: "D", from: 17 }],
  };
  const languageFor = (accepts: string | null) => {
    const { language } = forReader(offered, accepts);
    return language && ("missing" in language ? `no ${language.missing}` : `${language.name}${language.voices ? " with voices" : ""}`);
  };

  test.each([
    ["de-DE,de;q=0.9,en-US;q=0.8", "German"],
    ["de-CH", "German"],
    ["en-GB,en;q=0.9", "English with voices"],
    ["pt-BR", "Portuguese"],
    ["pt-PT", "Portuguese (Brazil)"],
    ["no", "Norwegian"],
    ["zh-TW", "no Chinese"],
    ["zh", "Chinese"],
    ["fr;q=0.4,ja;q=0.8", "no Japanese"],
    ["*", "English with voices"],
    ["", "English with voices"],
    [null, "English with voices"],
  ])("whoever reads %s finds %s", (accepts, expected) => {
    expect(languageFor(accepts)).toBe(expected);
  });

  test.each([
    ["en-US", "ESRB"], ["ja", "CERO"], ["fr-FR", "PEGI"], ["de-DE", "PEGI"], ["en,de-AT;q=0.5", "PEGI"], ["ko-KR", "PEGI"],
  ])("whoever reads %s sees the rating of %s", (accepts, board) => {
    expect(forReader(offered, accepts).rating?.board).toBe(board);
  });

  test("a list of one or two languages is unfinished, so it names what it has", () => {
    const only = (...locales: string[]) => forReader({ ...offered, languages: offered.languages.filter(({ locale }) => locales.includes(locale)) }, "fr").language;
    expect(only("en-US", "de-DE")).toMatchObject({ name: "English", voices: true });
    expect(only("de-DE")).toMatchObject({ name: "German", voices: false });
    expect(only("en-US", "de-DE", "pt-BR")).toEqual({ missing: "French" });
  });

  test("says nothing where nothing is known", () => {
    expect(forReader({ languages: [], ratings: [] }, "de")).toEqual({ language: null, rating: null });
  });
});

describe("a wish for company", () => {
  const plays = (...ways: [WayToPlay["way"], WayToPlay["place"], (number | null)?][]) => playsOf(ways.map(([way, place, players = null]) => ({ way, place, players })));

  test("is fulfilled by the place and the number, whether people play as a team or not", () => {
    expect(plays(["alone", "unknown"])).toEqual(["alone"]);
    expect(plays(["together", "screen", 2])).toEqual(["two-on-one-screen"]);
    expect(plays(["against", "screen", 4], ["together", "online", 3])).toEqual(["two-on-one-screen", "four-on-one-screen", "two-online"]);
    expect(plays(["others", "online", 12])).toEqual(["two-online", "four-online"]);
    // Two of us with a handheld each don't sit at one screen.
    expect(plays(["together", "room", 4])).toEqual([]);
  });

  test("is only perhaps fulfilled where nobody says how many can play, or where", () => {
    expect(plays(["together", "screen"])).toEqual(["two-on-one-screen", "perhaps-four-on-one-screen"]);
    expect(plays(["alone", "unknown"], ["together", "unknown"])).toEqual([
      "alone", "perhaps-two-on-one-screen", "perhaps-four-on-one-screen", "perhaps-two-online", "perhaps-four-online",
    ]);
    expect(plays()).toEqual(["perhaps-alone"]);
    // Where IGDB names one place, the other isn't open.
    expect(plays(["crowd", "online"], ["together", "unknown"])).not.toContain("perhaps-two-on-one-screen");
    expect(plays(["against", "online"], ["together", "unknown"])).toEqual(["two-online", "perhaps-four-online"]);
  });

  test("many others online are enough for two and for four", () => {
    expect(plays(["crowd", "online"])).toEqual(["many-online", "two-online", "four-online"]);
  });

  test("nothing is sure and open at once", () => {
    const all = plays(["together", "screen", 2], ["against", "screen"], ["others", "unknown"], ["crowd", "online"]);
    expect(all.filter((play) => all.includes(`perhaps-${play}`))).toEqual([]);
  });
});

describe("with the catalog", () => {
  let sql: Awaited<ReturnType<typeof madeUpDatabase>>;
  beforeAll(async () => {
    sql = await madeUpDatabase();
  });
  const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;

  test("a rebuild reads it for every listed game, and forgets what isn't said anymore", async () => {
    const karts = await idOf(16);
    expect(await readWays(sql, karts)).toEqual([
      { way: "alone", place: "unknown", players: null },
      { way: "against", place: "screen", players: 4 },
      { way: "against", place: "online", players: 12 },
    ]);
    await sql`update games set multiplayer = '[{"offlinemax": 2}]', mode_ids = '{2}' where id = ${karts}`;
    await sql.begin((tx) => rebuildWays(tx));
    expect(await readWays(sql, karts)).toEqual([{ way: "against", place: "screen", players: 2 }]);
    expect(await sql`select plays from catalog where game_id = ${karts}`).toEqual([{ plays: ["two-on-one-screen", "130:two-on-one-screen"] }]);
  });

  test("what a port can counts for its game", async () => {
    const [game, port] = [await idOf(1), await idOf(35)];
    await sql`update games set type_id = 11, parent_igdb_id = 1, name = 'Ashfall Keep', mode_ids = '{3}', voice_language_ids = '{27}', age_rating_ids = '{39,18}' where id = ${port}`;
    await rebuildAll(sql);
    expect(await readWays(sql, game)).toContainEqual({ way: "together", place: "unknown", players: null });
    expect(await readOffered(sql, [game, port])).toEqual({
      languages: [{ name: "German", locale: "de-DE", voices: true, texts: false }],
      ratings: [{ board: "USK", sign: "0", from: 0 }],
    });
  });

  test("the letters of a board are ages, except where it names none", async () => {
    const game = await idOf(9);
    await sql`update games set age_rating_ids = '{6,16,28,35,37,1}' where id = ${game}`;
    const { ratings } = await readOffered(sql, [game]);
    expect(Object.fromEntries(ratings.map(({ board, sign, from }) => [`${board} ${sign}`, from]))).toEqual({
      "ESRB M": 17, "CERO D": 17, "CLASS_IND L": 0, "ACB PG": null, "ACB MA 15+": 15,
    });
  });
});

test("a mode belongs to the platform that supports it", async () => {
  const sql = await madeUpDatabase();
  const [game] = await sql`select id from games where igdb_id = 16`;
  await sql`update catalog set platform_ids = '{6,48,33}' where game_id = ${game!.id}`;
  await sql`update games set platform_ids = '{6,48,33}', mode_ids = '{2,3,4}', multiplayer =
    '[{"platform":6,"offlinecoopmax":2,"splitscreen":true},{"platform":48,"onlinecoopmax":4}]' where id = ${game!.id}`;
  await sql.begin((tx) => rebuildWays(tx));
  const matches = async (id: number, perhaps = false) => (await sql`select from catalog c where game_id = ${game!.id} and ${canPlay(sql, "two-on-one-screen", perhaps, [id])}`).length;
  expect(await matches(6)).toBe(1);
  expect(await matches(48)).toBe(0);
  expect(await matches(48, true)).toBe(1);
  expect(await matches(33)).toBe(1);
  expect(await matches(33, true)).toBe(0);
});

test("a single-platform port supplies its own unlabelled multiplayer evidence", () => {
  const base = { platforms: [PC], modes: [alone], multiplayer: [] };
  const port = { platforms: [PS4], modes: [coop], multiplayer: [{ offlinecoopmax: 2 }] };
  const all = { ...port, genres: [], platforms: [PC, PS4], modes: [alone, coop] };
  const { plays } = playFilters(all, [base, port], typeOf);
  expect(plays).toContain("48:two-on-one-screen");
  expect(plays).toContain("6:two-on-one-screen");
});

test("eight online and six on one screen require those capacities on that version", () => {
  const game = { platforms: [PC, PS4], modes: [], genres: [], multiplayer: [{ platform: PC, onlinemax: 4, offlinemax: 4 }, { platform: PS4, onlinemax: 8, offlinemax: 6 }] };
  const { plays } = playFilters(game, [game], typeOf);
  for (const key of ["8-online", "6-on-one-screen"]) {
    expect(plays).toContain(key);
    expect(plays).toContain(`48:${key}`);
    expect(plays).not.toContain(`6:${key}`);
    expect(plays).not.toContain(`6:perhaps-${key}`);
  }
});

test("a missing record inherits the game while a different record leaves room for doubt", () => {
  const game = { platforms: [PC, PS4, 130], modes: [splitScreen], genres: [], multiplayer: [{ platform: PS4, onlinemax: 4 }, { platform: 130, offlinemax: 2 }] };
  const { plays } = playFilters(game, [game], typeOf);
  expect(plays).toContain("6:two-online");
  expect(plays).toContain("6:two-on-one-screen");
  expect(plays).toContain("48:perhaps-two-on-one-screen");
  expect(plays).toContain("130:perhaps-two-online");
  expect(plays).not.toContain("130:two-online");
  expect(plays).not.toContain("48:two-on-one-screen");
});

test("unlabelled multiplayer evidence applies to all versions without making up a number", () => {
  const game = { platforms: [PC, PS4], modes: [], genres: [], multiplayer: [{ onlinecoop: true }] };
  const { plays } = playFilters(game, [game], typeOf);
  expect(plays).toContain("6:two-online");
  expect(plays).toContain("48:perhaps-four-online");
  expect(plays).not.toContain("48:perhaps-two-on-one-screen");
});

test("an explicit limit of one rules out a pair even if another version supports it", () => {
  const game = { platforms: [PC, PS4], modes: [], genres: [], multiplayer: [{ platform: PC, onlinemax: 1 }, { platform: PS4, onlinemax: 4 }] };
  const { plays } = playFilters(game, [game], typeOf);
  expect(plays).not.toContain("6:two-online");
  expect(plays).not.toContain("6:perhaps-two-online");
});

test("a split screen explicitly named by the platform is enough for two", () => {
  const game = { platforms: [PC, PS4], modes: [splitScreen], genres: [], multiplayer: [{ platform: PC, splitscreen: true, onlinemax: 4 }] };
  const { plays } = playFilters(game, [game], typeOf);
  expect(plays).toContain("6:two-on-one-screen");
  expect(plays).not.toContain("6:perhaps-two-on-one-screen");
});

test("a version's own screen still counts when a larger network game masks it", () => {
  const game = { platforms: [PC, PS4], modes: [], genres: [], multiplayer: [{ platform: PC, offlinemax: 16, lancoop: true }, { platform: PS4, offlinemax: 4 }] };
  const { plays } = playFilters(game, [game], typeOf);
  expect(plays).toContain("48:four-on-one-screen");
});

describe("as a team", () => {
  const team = (multiplayer: Multiplayer[], { modes = [alone, several, coop], genres = [shooter], platforms = [PS4] }: { modes?: number[]; genres?: number[]; platforms?: number[] } = {}) =>
    playFilters({ modes, genres, multiplayer, platforms }, [{ modes, multiplayer, platforms }], typeOf).plays.filter((play) => /^(?:perhaps-)?team-/.test(play));

  test("counts how many play together, and not how many play", () => {
    expect(team([{ offlinecoop: true, offlinecoopmax: 2, offlinemax: 4, onlinecoop: true, onlinecoopmax: 4, onlinemax: 16 }])).toEqual([
      "team-of-two-on-one-screen", "team-of-two-online", "team-of-four-online",
    ]);
  });

  test.each([[shooter], [racing], [fighting], [ADVENTURE]])("is nothing that the genre %i says", (genre) => {
    expect(team([{ offlinemax: 4, onlinemax: 8 }], { modes: [alone, several], genres: [genre] })).toEqual([]);
  });

  test("is only perhaps what modes and a number for everybody suggest", () => {
    expect(team([], { modes: [coop, splitScreen] })).toEqual(["perhaps-team-of-two-on-one-screen", "perhaps-team-of-four-on-one-screen"]);
    expect(team([{ offlinecoop: true, offlinemax: 4 }], { genres: [ADVENTURE] })).toEqual(["team-of-two-on-one-screen", "perhaps-team-of-four-on-one-screen"]);
  });

  test("needs one screen, and not two handhelds", () => {
    expect(team([{ offlinecoop: true, offlinecoopmax: 4 }], { platforms: [HANDHELD] })).toEqual([]);
  });

  test("belongs to the platform that has it", () => {
    const multiplayer = [{ platform: PC, offlinecoop: true, offlinecoopmax: 4 }, { platform: PS4, offlinecoop: true, offlinecoopmax: 2, offlinemax: 4 }];
    const { plays } = playFilters({ modes: [coop], genres: [shooter], multiplayer, platforms: [PC, PS4] }, [{ modes: [coop], multiplayer, platforms: [PC, PS4] }], typeOf);
    expect(plays).toEqual(expect.arrayContaining(["6:team-of-four-on-one-screen", "48:team-of-two-on-one-screen", "48:four-on-one-screen"]));
    expect(plays.filter((play) => /^48:(?:perhaps-)?team-of-four-on/.test(play))).toEqual([]);
  });
});
