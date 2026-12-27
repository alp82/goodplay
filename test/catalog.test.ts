import { describe, expect, onTestFinished, test } from "vitest";
import { rebuildSearchNames } from "../core/catalog/rebuild.ts";
import { getGame } from "../core/catalog/game.ts";
import { getFilterOptions, getStartPage } from "../core/catalog/overview.ts";
import { forgetWords } from "../core/catalog/known-words.ts";
import { normalizeName } from "../core/catalog/names.ts";
import { canBeUnknown, catalogPath, type Play, PLAYS, readCatalogQuery, withSide } from "../core/catalog/query.ts";
import { firstRelease } from "../core/catalog/releases.ts";
import { findGames } from "../core/catalog/search.ts";
import { countPlays } from "../core/catalog/ways.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { loadSimilarityGames } from "../core/similarity/rebuild.ts";
import { madeUpDatabase } from "./support/database.ts";

const sql = await madeUpDatabase();

const TODAY = new Date("2026-12-22T12:00:00Z");
const find = (search: string) => findGames(sql, readCatalogQuery(new URLSearchParams(search)), TODAY);
const names = async (search: string) => (await find(search)).games.map((game) => game.name);
const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
async function pageOf(igdbId: number) {
  const lookup = await getGame(sql, await idOf(igdbId));
  if (lookup?.found !== "page") throw new Error(`Game ${igdbId} has no page.`);
  return lookup.page;
}

describe("search", () => {
  test.each([
    ["as typed", "skerry light", "Skerry Light"],
    ["the beginning of a word", "sker", "Skerry Light"],
    ["a typo", "skery lihgt", "Skerry Light"],
    ["a typo in one of several words", "inspecter grebe", "Inspector Grebe"],
    ["swapped letters", "zepplein weather", "Zeppelin Weather"],
    ["an acronym", "2dd", "Two Doors Down"],
    ["a Japanese title", "灰の砦", "Ashfall Keep"],
    ["a number for a Roman numeral", "tidelock 3", "Tidelock III"],
    ["a Roman numeral for a number", "kart kobolds ii", "Kart Kobolds 2"],
    ["no accents", "emigres clock", "Inspector Grebe and the Émigré's Clock"],
    ["and for &", "smoker and veil", "Smoker & Veil"],
    ["words written apart", "hook line", "Hookline"],
    ["words run together", "skerrylight", "Skerry Light"],
    ["the first words run together", "twodoors", "Two Doors Down"],
    ["swapped letters in a short word", "prul", "Purl Harbour"],
  ])("finds a game by %s", async (_, text, name) => {
    expect((await names(`q=${encodeURIComponent(text)}`))[0]).toBe(name);
  });

  test("an edition's name leads to its main game and says so", async () => {
    const { games } = await find("q=ashfall+keep+winter+edition");
    expect(games[0]).toMatchObject({ name: "Ashfall Keep", matchedName: "Ashfall Keep: Winter Edition" });
    expect(await names("q=kart+kobolds+deluxe")).not.toContain("Kart Kobolds Deluxe");
  });

  test("an exact name comes before longer ones", async () => {
    expect((await names("q=ashfall+keep"))[0]).toBe("Ashfall Keep");
    expect((await names("q=tidelock"))[0]).toBe("Tidelock");
  });

  test("the name of a known game brings no names that only look like it", async () => {
    expect(await names("q=ashfall+tactics")).toEqual(["Ashfall Tactics"]);
    // Somebody wrote a slip down as another name of it. It is a slip all the same.
    const [{ id }] = await sql<[{ id: number }]>`select id from games where name = 'Ashfall Tactics'`;
    await sql`
      insert into search_names (game_id, source_game_id, kind, name, normalized)
      values (${id}, ${id}, 'alternative', 'Ashfall Tatics', 'ashfall tatics')`;
    onTestFinished(async () => void (await sql`delete from search_names where normalized = 'ashfall tatics'`));
    expect(await names("q=ashfall+tatics")).toContain("Ashfall Keep");
  });

  test("a game with the text in its own name comes before one that only has it inside another name", async () => {
    // Far better known than Inspector Grebe, like the game whose French name has a "céleste" in it.
    const [{ id }] = await sql<[{ id: number }]>`select game_id as id from catalog where name = 'Ashfall Keep'`;
    const call = async (name: string) => void (await sql`
      insert into search_names (game_id, source_game_id, kind, name, normalized) values (${id}, ${id}, 'alternative', ${name}, ${normalizeName(name)})`);
    onTestFinished(async () => void (await sql`delete from search_names where game_id = ${id} and normalized like '%grebe%'`));
    const others = await names("q=grebe");
    await call("La Forteresse du grebe");
    const { games } = await find("q=grebe");
    expect(games.map(({ name }) => name)).toEqual([...others, "Ashfall Keep"]);
    expect(games.map(({ comesBehind }) => comesBehind)).toEqual([...others.map(() => false), true]);
    // Another name that begins with the text is what a series is called for short.
    await call("Grebe 5");
    expect((await find("q=grebe")).games.find(({ name }) => name === "Ashfall Keep")).toMatchObject({ matchedName: "Grebe 5", comesBehind: false });
    // Where no game has it in its own name, it is what was meant.
    expect((await find("q=forteresse")).games[0]).toMatchObject({ name: "Ashfall Keep", comesBehind: false });
  });

  test("the other parts of a series come behind the one that was asked for", async () => {
    expect(await names("q=ashfall+keep+2")).toEqual(["Ashfall Keep II: The Thaw", "Ashfall Keep", "Ashfall Keep Remastered"]);
  });

  test("finds nothing for nonsense or for punctuation", async () => {
    expect(await find("q=xqzzyqvw")).toMatchObject({ games: [], total: 0 });
    expect(await find("q=%21%21%25")).toMatchObject({ games: [], total: 0 });
  });

  test("gives the same answer however the database happens to read its tables", async () => {
    // Ten known words, all one slip away from the typed one and none better known than the others.
    const words = ["quabbla", "quabble", "quabbli", "quabblo", "quabblu", "quabbly", "quabbld", "quabblk", "quabbls", "quabblt"];
    const games = await sql<{ id: number }[]>`
      select game_id as id from catalog where not erotic order by game_id limit ${words.length * 2}`;
    const rows = games.map(({ id }, index) => ({ word: words[index % words.length]!, id }));
    await sql`
      insert into search_names (game_id, source_game_id, kind, name, normalized)
      select id, id, 'alternative', word || spelling, word || lower(spelling)
      from jsonb_to_recordset(${sql.json(rows)}) as r(word text, id int), unnest(array[' One', ' Two']) spelling`;
    await sql`insert into search_words select word, 4, 0 from unnest(${words}::text[]) word`;
    forgetWords();
    onTestFinished(async () => {
      forgetWords();
      await sql`delete from search_names where normalized like 'quabbl%'`;
      await sql`delete from search_words where word like 'quabbl%'`;
    });
    const before = await find("q=quabblx");
    expect(before.total).toBe(16);
    // An update moves a row to the end of its table.
    await sql`update search_words set names = names where word = any(${words.slice(0, 5)}::text[])`;
    await sql`update search_names set kind = kind where normalized like 'quabbl_ one'`;
    forgetWords();
    expect(await find("q=quabblx")).toEqual(before);
  });

  test("a word in too many names finds the same games, though not all names are read", async () => {
    const before = [await find("q=the"), await find("q=the&sort=name"), await find("q=the&platform=mac")];
    expect(before.map(({ total }) => total > 0)).toEqual([true, true, true]);
    const [game] = before[0]!.games.slice(-1);
    await sql`
      insert into search_names (game_id, source_game_id, kind, name, normalized)
      select ${game!.id}, ${game!.id}, 'alternative', 'Another The ' || number, 'another the ' || number from generate_series(1, 10001) number`;
    onTestFinished(async () => void (await sql`delete from search_names where normalized like 'another the %'`));
    expect([await find("q=the"), await find("q=the&sort=name"), await find("q=the&platform=mac")]).toEqual(before);
  });

  test("works together with filters and another order", async () => {
    expect(await names("q=ashfall&platform=game-boy")).toEqual(["Ashfall Tactics"]);
    expect(await names("q=tidelock&sort=newest")).toEqual(["Tidelock III", "Tidelock: Below Zero Hour", "Tidelock"]);
  });
});

describe("the catalog", () => {
  test("lists main games only, and leaves erotic ones out unless asked for", async () => {
    const all = await find("sort=name");
    expect(all.total).toBe(34);
    expect(await names("q=velvet")).toEqual([]);
    expect(await names("q=velvet&erotic=1")).toEqual(["Velvet Hours"]);
  });

  test("filters by genre, theme, platform and years together", async () => {
    expect(await names("genre=puzzle&platform=mac&sort=name")).toEqual(["Two Doors Down"]);
    expect(await names("theme=horror&sort=name")).toEqual(["Darker Nights", "Lamp Black", "Marrow Deep", "Skerry Light"]);
    expect(await names("from=1993&to=1998&sort=name")).toEqual(["Hookline", "Inspector Grebe", "Zeppelin Weather"]);
    expect(await find("genre=no-such-genre")).toMatchObject({ total: 0 });
  });

  test("a score filter only lets confident scores through", async () => {
    const { games } = await find("score=85&sort=best");
    expect(games.length).toBeGreaterThan(0);
    for (const game of games) {
      expect(game.scoreState).toBe("complete");
      expect(Math.round(game.combined!)).toBeGreaterThanOrEqual(85);
    }
  });

  test("sorts by score with games nobody rated last", async () => {
    const first = await find("sort=best");
    expect(first.games[0]!.name).toBe("Two Doors Down");
    const last = await find("sort=best&page=2");
    expect(last.games.at(-1)!.combined).toBeNull();
  });

  test.each(["critics", "players"] as const)("sorts and filters by what %s say once they were picked", async (side) => {
    const { games } = await find(`side=${side}&sort=best`);
    const scores = games.map((game) => game[side]);
    const rated = scores.filter((score) => score !== null);
    expect(rated.length).toBeGreaterThan(3);
    expect(scores.slice(0, rated.length)).toEqual(rated.toSorted((a, b) => b - a));
    expect(games.some((game) => game[side] !== null && game.combined === null), "one side is enough").toBe(true);
    const good = await find(`side=${side}&score=80`);
    expect(good.total).toBeGreaterThan(0);
    for (const game of good.games) expect(Math.round(game[side]!)).toBeGreaterThanOrEqual(80);
  });

  test("shows the same games in the same order for each side when nobody asked about scores", async () => {
    expect(await names("side=critics")).toEqual(await names(""));
    expect(await names("side=players&genre=puzzle&sort=newest")).toEqual(await names("genre=puzzle&sort=newest"));
  });

  /** The date of a game with these releases, asked for the way the catalog and the pages do. */
  async function dateFor(releases: string, gameStatus: string | null = null): Promise<string | undefined> {
    const id = await idOf(34);
    let found: string | undefined;
    await sql.begin(async (tx) => {
      // Every other game is in early access, which must not matter to this one.
      await tx`
        update games set status_id = (
          select t.id from terms t where t.kind = 'game-status'
            and t.name = case when games.id = ${id} then ${gameStatus}::text else 'Early Access' end)`;
      for (const [index, release] of releases.split(", ").entries()) {
        const [date, precision, ...status] = release.split(" ") as [string, string, ...string[]];
        await tx`
          insert into releases (igdb_id, game_id, status_id, date, precision, label)
          values (${900_000 + index}, ${id}, (select id from terms where kind = 'release-status' and name = ${status.join(" ")}),
            ${date}, ${precision}, ${release})`;
      }
      const [first] = await tx<{ date: string }[]>`
        select f.date::text from games g, lateral (${firstRelease(tx, tx`g.id`, TODAY)}) f where g.id = ${id}`;
      found = first?.date;
      await tx`rollback and chain`;
    });
    return found;
  }

  test.each([
    ["the exact day, when a vague date covers it", "2016-02-26 day Full Release, 2016-01-01 year Full Release", "2016-02-26"],
    ["the vague date, when the exact day comes later", "2017-02-26 day Full Release, 2016-01-01 year Full Release", "2016-01-01"],
    ["a day over the month and quarter around it", "2016-02-01 month Full Release, 2016-01-01 quarter Full Release, 2016-02-28 day Full Release", "2016-02-28"],
    ["a release over an earlier cancellation", "2015-01-01 day Cancelled, 2016-05-05 day Full Release", "2016-05-05"],
    ["nothing, when it was only cancelled", "2015-01-01 day Cancelled", undefined],
    ["the full release, not the early access before it", "2018-12-07 day Early Access, 2020-09-17 day Full Release", "2020-09-17"],
    ["the full release, also when IGDB gives it no status", "2018-12-07 day Early Access, 2020-09-17 day", "2020-09-17"],
    ["its first platform, not a later port", "2019-10-15 day Full Release, 2021-08-13 day Full Release, 2020-01-01 day", "2019-10-15"],
    ["the start of early access, as long as the full release is only planned", "2024-04-18 day Early Access, 2027-03-01 month Full Release", "2024-04-18"],
    ["the start of early access, when nothing else is planned", "2024-04-18 day Early Access, 2023-02-01 day Beta", "2024-04-18"],
    ["the first day it can be played, when nothing is out yet", "2027-06-01 day Early Access, 2028-01-01 year Full Release", "2027-06-01"],
    ["the announced release, not a test before it", "2026-02-01 day Beta, 2027-05-01 quarter Full Release", "2027-05-01"],
    ["the release, not the days before it for those who paid more", "2023-09-01 day Advanced Access, 2023-09-06 day Full Release", "2023-09-06"],
    ["a test, when no other date is known", "2024-08-21 day Beta", "2024-08-21"],
  ])("dates a game by %s", async (_, releases, expected) => {
    expect(await dateFor(releases)).toBe(expected);
  });

  test.each([
    ["Early Access", "2020-09-18"],
    [null, "2025-01-01"],
  ])("a planned year that has passed ends early access unless the game's status is still %s", async (status, expected) => {
    expect(await dateFor("2020-09-18 day Early Access, 2025-01-01 year", status)).toBe(expected);
  });

  test("a release without a status doesn't end early access while the game's status says it goes on", async () => {
    expect(await dateFor("2024-10-02 day Early Access, 2025-01-28 day", "Early Access")).toBe("2024-10-02");
    expect(await dateFor("2024-10-02 day Early Access, 2025-01-28 day Full Release", "Early Access")).toBe("2025-01-28");
  });

  test("a game that has left early access is shown, filtered and sorted by its full release", async () => {
    expect((await pageOf(23)).game).toMatchObject({ name: "Orthogonal", releaseLabel: "2 February 2016", releaseYear: 2016, status: null });
    expect(await names("from=2014&to=2014")).toEqual(["Two Doors Down"]);
    expect(await names("from=2016&to=2016&sort=name")).toEqual(["Orthogonal", "Tidelock"]);
    const newest = await names("sort=newest&to=2016");
    expect(newest.indexOf("Orthogonal")).toBeLessThan(newest.indexOf("Hexagonal Bees"));
  });

  test("a game still in early access has the day that began, and its page says so", async () => {
    expect((await pageOf(15)).game).toMatchObject({ releaseLabel: "15 July 2021", releaseYear: 2021, status: "Early Access" });
  });

  test("a full release is stronger than a game status that nobody has updated", async () => {
    const id = await idOf(23);
    await sql`update games set status_id = 4 where id = ${id}`;
    onTestFinished(async () => void (await sql`update games set status_id = null where id = ${id}`));
    expect((await pageOf(23)).game.status).toBeNull();
  });

  test("newest leaves out what isn't released yet", async () => {
    expect(await names("sort=newest")).not.toContain("Kart Kobolds 2");
    expect((await names("sort=newest"))[0]).toBe("Soil & Circuit");
  });

  test("newest waits for the end of a vague date", async () => {
    const newestOn = async (today: string) =>
      (await findGames(sql, readCatalogQuery(new URLSearchParams("sort=newest")), new Date(today))).games[0]!.name;
    expect(await newestOn("2027-12-30")).toBe("Soil & Circuit");
    expect(await newestOn("2027-12-31")).toBe("Kart Kobolds 2");
  });

  test("pages don't overlap and together hold everything", async () => {
    const pages = await Promise.all([1, 2, 3].map((page) => find(`sort=name&page=${page}`)));
    expect(pages[0]!.pageCount).toBe(2);
    const ids = pages.flatMap((page) => page.games.map((game) => game.id));
    expect(new Set(ids).size).toBe(34);
    expect(pages[2]!).toMatchObject({ games: [], total: 34 });
    expect(await find("q=ashfall&page=9")).toMatchObject({ games: [] });
  });

  describe("the number of all games", () => {
    const setCount = async (games: number) => void (await sql`update catalog_counts set games = ${games}`);
    const counted = async (search: string) => {
      const { total, listed, hasMoreThanTotal, pageCount } = await find(search);
      return { total, listed, hasMoreThanTotal, pageCount };
    };

    test.each(["", "sort=best&side=players", "sort=name&page=2"])("is the rebuild's for '%s', and the pages still end at the limit", async (search) => {
      expect(await counted(search)).toEqual({ total: 34, listed: 34, hasMoreThanTotal: false, pageCount: 2 });
      onTestFinished(() => setCount(34));
      await setCount(352_481);
      expect(await counted(search)).toEqual({ total: 10_000, listed: 352_481, hasMoreThanTotal: true, pageCount: 417 });
    });

    test.each(["q=ashfall", "platform=pc-microsoft-windows", "from=1980", "score=1", "play=alone", "erotic=1", "sort=newest"])("isn't said of %s", async (search) => {
      const before = await counted(search);
      expect(before.listed).toBeNull();
      onTestFinished(() => setCount(34));
      await setCount(352_481);
      expect(await counted(search)).toEqual(before);
    });

    test("is counted up to the limit while no rebuild has said it", async () => {
      onTestFinished(() => setCount(34));
      await setCount(0);
      expect(await counted("")).toEqual({ total: 34, listed: null, hasMoreThanTotal: false, pageCount: 2 });
    });
  });

  test("finds games by whom one plays with, and keeps apart those of which nobody knows", async () => {
    expect(await names("play=two-on-one-screen&sort=name")).toEqual(["Kart Kobolds", "Kart Kobolds 2", "Two Doors Down"]);
    expect(await names("play=four-on-one-screen")).toEqual(["Kart Kobolds"]);
    expect(await names("play=four-on-one-screen&perhaps=1&sort=name")).toEqual(["Ashfall Keep II: The Thaw", "Kart Kobolds 2", "Tidelock"]);
    expect(await names("play=four-online&platform=switch")).toEqual(["Kart Kobolds"]);
    expect(await names("play=many-online")).toEqual([]);
    for (const play of Object.keys(PLAYS).filter((one) => canBeUnknown(one as Play))) {
      const [sure, perhaps] = await Promise.all([names(`play=${play}`), names(`play=${play}&perhaps=1`)]);
      expect(sure.filter((name) => perhaps.includes(name))).toEqual([]);
    }
  });

  test("says how many games each wish for company leaves, as the lists do", async () => {
    const counts = await countPlays(sql);
    for (const [play, games] of Object.entries(counts)) expect([play, (await find(`play=${play}`)).total]).toEqual([play, games]);
    expect(counts).toMatchObject({ alone: 8, "two-on-one-screen": 3, "many-online": 0 });
  });

  test("filters offer only what some game has", async () => {
    const { platforms, genres } = await getFilterOptions(sql);
    expect(platforms.find((platform) => platform.slug === "game-boy")).toMatchObject({ games: 3 });
    expect(genres.map((genre) => genre.name)).not.toContain("Pinball");
  });
});

describe("the URL", () => {
  test("holds the whole query and leaves out defaults", () => {
    const path = "/games?q=keep&play=two-online&age=12&genre=puzzle&platform=mac&from=1990&to=2020&score=80&perhaps=1&sort=best&page=3";
    expect(catalogPath(readCatalogQuery(new URL(path, "http://localhost").searchParams))).toBe(path);
    expect(catalogPath(readCatalogQuery(new URLSearchParams("q=&genre=&sort=popular&page=1")))).toBe("/games");
  });

  test("says whose scores count, unless it is both", () => {
    expect(catalogPath(readCatalogQuery(new URLSearchParams("side=players&genre=puzzle")))).toMatch(/[?&]side=players/);
    expect(catalogPath(readCatalogQuery(new URLSearchParams("side=both")))).toBe("/games");
    expect(readCatalogQuery(new URLSearchParams("side=toString")).side).toBe("both");
    expect(withSide("/game/1-ashfall-keep", "critics")).toBe("/game/1-ashfall-keep?side=critics");
    expect(withSide("/games?genre=puzzle", "critics")).toBe("/games?genre=puzzle&side=critics");
    expect(withSide("/games?genre=puzzle&side=critics", "both")).toBe("/games?genre=puzzle");
  });

  test("keeps any age of a child, and none of a grown-up", () => {
    expect(["1", "8", "17", "18", "0", "x"].map((age) => readCatalogQuery(new URLSearchParams({ age })).age)).toEqual([1, 8, 17, null, null, null]);
  });

  test("survives a null character", async () => {
    expect(await find("genre=%00&theme=horror%00&q=%00")).toMatchObject({ total: 4 });
  });

  test("ignores what makes no sense", () => {
    expect(readCatalogQuery(new URLSearchParams("page=-2&score=900&from=abc&sort=constructor"))).toMatchObject({
      page: 1, score: null, from: null, sort: "popular",
    });
    expect(readCatalogQuery(new URLSearchParams("sort=relevance")).sort).toBe("popular");
    expect(readCatalogQuery(new URLSearchParams("play=toString&perhaps=1"))).toMatchObject({ play: null, perhaps: false });
    // Whether many others are online is always known.
    expect(readCatalogQuery(new URLSearchParams("play=many-online&perhaps=1"))).toMatchObject({ play: "many-online", perhaps: false });
  });
});

describe("a game's page", () => {
  test("folds editions and add-ons under the main game, also those of an edition", async () => {
    const { folded } = await pageOf(1);
    expect(folded.map((entry) => [entry.name, entry.kind])).toEqual([
      ["Ashfall Keep: The Hollow Crown", "addon"],
      ["Ashfall Keep: Winter Edition", "edition"],
      ["Winter Edition Soundtrack Pack", "addon"],
    ]);
    expect(await getGame(sql, await idOf(5))).toMatchObject({ found: "folded", main: { slug: "ashfall-keep" } });
    expect(await getGame(sql, 999_999)).toBeNull();
  });

  test("shows remasters and bundles as games of their own", async () => {
    expect((await pageOf(1)).versions.map((version) => [version.name, version.type])).toEqual([
      ["Ashfall Keep Remastered", "Remaster"],
    ]);
  });

  test("lists mods apart from other versions, and suggests neither the mod nor its game to the other", async () => {
    const [game, mod] = [await pageOf(10), await pageOf(37)];
    expect(game.mods).toMatchObject({ total: 1, games: [{ name: "Darker Nights" }] });
    expect(game.versions).toEqual([]);
    expect(mod.versions.map((version) => version.name)).toEqual(["Skerry Light"]);
    expect(game.similar.map((other) => other.name)).not.toContain("Darker Nights");
    expect(mod.similar.map((other) => other.name)).not.toContain("Skerry Light");
  });

  test("doesn't take a program file for a name", async () => {
    expect((await pageOf(10)).game.alternativeNames).toEqual([]);
    expect(await names("q=keepthelamp")).toEqual([]);
  });

  test("keeps each source with its own number, count and link", async () => {
    const { sources, game } = await pageOf(1);
    expect(sources.map(({ source, audience, votes }) => ({ source, audience, votes }))).toEqual([
      { source: "igdb", audience: "critics", votes: 31 },
      { source: "igdb", audience: "players", votes: 912 },
      { source: "steam", audience: "players", votes: 912 * 14 },
    ]);
    expect(sources[2]!.urls).toEqual(["https://store.steampowered.com/app/4000000001/"]);
    expect(game.scoreState).toBe("complete");
  });

  test("says which side is missing", async () => {
    expect((await pageOf(9)).game).toMatchObject({ scoreState: "players-only", combined: null, criticVotes: 0 });
    expect((await pageOf(26)).game).toMatchObject({ scoreState: "critics-only", combined: null, playerVotes: 0 });
    expect((await pageOf(6)).game).toMatchObject({ scoreState: "players-only", combined: null, criticVotes: 2 });
    expect((await pageOf(21)).game).toMatchObject({ scoreState: "too-few-votes", combined: null });
    expect((await pageOf(19)).game).toMatchObject({ scoreState: "none", combined: null });
  });

  test("suggests similar games with a reason, without versions of itself and with little of its own series", async () => {
    const { similar } = await pageOf(1);
    const suggested = similar.map((game) => game.name);
    expect(suggested).not.toContain("Ashfall Keep Remastered");
    expect(suggested).not.toContain("Ashfall Keep: The Hollow Crown");
    expect(suggested).toContain("The Falconer's Debt");
    expect(suggested.filter((name) => name.startsWith("Ashfall"))).toHaveLength(2);
    expect(similar.every((game) => game.reason.length > 0)).toBe(true);
    expect(similar.find((game) => game.name === "The Falconer's Debt")!.reason).toContain("falconry");
  });
  test("suggests no game for a detail or a word that fits thousands of games", async () => {
    const airships = (await pageOf(27)).similar;
    // Both have a British accent, and nothing else in common.
    expect(airships.map((game) => game.name)).not.toContain("Purl Harbour");
    const reasons = (await Promise.all([1, 10, 20, 24, 26, 27, 28].map(pageOf))).flatMap((page) => page.similar.map((game) => game.reason));
    expect(reasons.length).toBeGreaterThan(20);
    for (const reason of reasons) {
      expect(reason).not.toMatch(/british accent|e3 2031|indie|adventure|simulator|single player|first person|side view/i);
    }
  });
  test("knows two spellings of one trait, and doesn't add what it already says", async () => {
    const { similar } = await pageOf(24);
    // One is about "deck building" and the other about "deckbuilding", and both are card games.
    expect(similar.find((game) => game.name === "Card Sharp Marsh")!.reason).toBe("Shares deck-building");
  });

  test("has suggestions for every game about which anything is known", async () => {
    const without = await sql`
      select g.name from catalog c join games g on g.id = c.game_id
      left join similar_games s on s.game_id = c.game_id
      where coalesce(jsonb_array_length(s.items), 0) = 0`;
    expect(without).toEqual([{ name: "Nothing Known" }]);
  });
});

test("the start page counts the catalog and shows confident scores only", async () => {
  const start = await getStartPage(sql, "both", TODAY);
  const [listed] = await sql<{ games: number }[]>`select count(*)::int as games from catalog where not erotic`;
  expect(start.games).toBe(34);
  expect(start.games, "as many as the list behind it").toBe(listed!.games);
  expect(start.best.every((game) => game.scoreState === "complete")).toBe(true);
  expect(start.newest[0]!.name).toBe("Soil & Circuit");
  expect(start.popular[0]!.name).toBe("Two Doors Down");
});

test("the start page shows the best for the side that was picked", async () => {
  const start = await getStartPage(sql, "critics", TODAY);
  const scores = start.highest.map((game) => game.critics!);
  expect(scores).toEqual(scores.toSorted((a, b) => b - a));
  // The wall shows the same games for every side, so that only their covers change.
  const both = await getStartPage(sql, "both", TODAY);
  expect(start.best).toEqual(both.best);
  expect(both.highest).toEqual(both.best);
});

test("two remasters of one game are versions of each other, and a mod is one of its game only", async () => {
  const [original, remaster, port, mod, other] = await Promise.all([1, 6, 12, 23, 26].map(idOf));
  await sql.begin(async (tx) => {
    await tx`update games set type_id = 11, parent_igdb_id = 1 where id = ${port!}`;
    await tx`update games set type_id = 5, parent_igdb_id = 1 where id in (${mod!}, ${other!})`;
    const games = await loadSimilarityGames(tx);
    const versions = (id: number | undefined) => games.find((game) => game.id === id)!.versions;
    expect(versions(remaster)).toEqual(expect.arrayContaining([original, port]));
    expect(versions(port)).toEqual(expect.arrayContaining([original, remaster]));
    expect(versions(mod)).toEqual([original]);
    await tx`rollback and chain`;
  });
});

test("a game that isn't out yet is never suggested", async () => {
  const isSuggestable = async (igdbId: number, today: string) => {
    const [id, games] = [await idOf(igdbId), await loadSimilarityGames(sql, new Date(today))];
    return games.find((game) => game.id === id)!.suggestable;
  };
  const [kobolds, lantern, unknown] = [18, 31, 34];
  expect(await isSuggestable(kobolds, "2027-12-30")).toBe(false);
  expect(await isSuggestable(kobolds, "2027-12-31")).toBe(true);
  // "To be announced" is not the same as an old game whose date IGDB doesn't know.
  expect(await isSuggestable(lantern, "2030-01-01")).toBe(false);
  expect(await isSuggestable(unknown, "2026-11-04")).toBe(true);
});

test("a game of the same name by the same developer counts as a version of it", async () => {
  const games = await loadSimilarityGames(sql);
  const [first, second] = [await idOf(1), await idOf(9)];
  expect(games.find((game) => game.id === first)!.versions).not.toContain(second);
  await sql.begin(async (tx) => {
    await tx`update catalog set name = 'Ashfall Keep!' where game_id = ${second}`;
    await tx`
      insert into game_companies (game_id, company_id, developer, publisher, porting, supporting)
      select ${second}, company_id, true, false, false, false from game_companies where game_id = ${first} and developer
      on conflict (game_id, company_id) do update set developer = true`;
    const changed = await loadSimilarityGames(tx);
    expect(changed.find((game) => game.id === first)!.versions).toContain(second);
    // Leaves the shared catalog as it was.
    await tx`rollback and chain`;
  });
});

test("rebuilding again changes nothing", async () => {
  const read = async () => [
    await sql`select * from catalog order by game_id`,
    await sql`select game_id, items from similar_games order by game_id`,
    await sql`select * from search_names order by game_id, normalized`,
    await sql`select game_id, state, combined, breakdown from game_scores order by game_id`,
    await sql`select * from ways_to_play order by game_id, way, place`,
  ];
  const before = await read();
  await rebuildAll(sql);
  expect(await read()).toEqual(before);
});

test("a primary numbered title beats a popular longer number", async () => {
  const local = await madeUpDatabase();
  for (const [igdb, name, popularity] of [[1, "Racer II", 0], [9, "Racer XX", 1000]] as const) {
    await local`update games set name = ${name} where igdb_id = ${igdb}`;
    await local`update catalog set name = ${name}, sort_name = ${normalizeName(name)}, popularity = ${popularity} where game_id = (select id from games where igdb_id = ${igdb})`;
  }
  await local.begin((tx) => rebuildSearchNames(tx));
  const list = async (q: string) => (await findGames(local, readCatalogQuery(new URLSearchParams({ q })), TODAY)).games.map(({ name }) => name);
  expect((await list("Racer 2")).slice(0, 2)).toEqual(["Racer II", "Racer XX"]);
  expect((await list("Racer II"))[0]).toBe("Racer II");
  expect((await list("Racer"))[0]).toBe("Racer XX");
});
