import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { getGame } from "../core/catalog/game.ts";
import { readCatalogQuery } from "../core/catalog/query.ts";
import { findGames } from "../core/catalog/search.ts";
import { importAll } from "../core/igdb/import.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { WikidataClient } from "../core/wikidata/client.ts";
import { importWikidata, type WikidataImportOptions } from "../core/wikidata/import.ts";
import { isAllowedUrl, linksToAdd } from "../core/wikidata/links.ts";
import { type ItemClaim, settleItemClaims } from "../core/wikidata/match.ts";
import { decideWikidataMatch } from "../core/wikidata/rebuild.ts";
import { startFakeWikidata } from "../made-up/fake-wikidata.ts";
import { type MadeUpItem, madeUpItemId, madeUpItems } from "../made-up/wikidata.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { fastClock, world } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

const DAY = 24 * 60 * 60 * 1000;
const isDetails = (query: string) => query.includes("VALUES ?item");
const itemsIn = (query: string) => [...new Set(query.match(/wd:Q9\d+/g))];

async function setup(items: MadeUpItem[] = madeUpItems()) {
  const imported = await world(sql);
  await importAll(imported.options());
  await rebuildAll(sql);
  const wikidata = await startFakeWikidata(items);
  onTestFinished(() => wikidata.close());
  let time = new Date("2026-12-02T00:00:00Z");
  const read = (more: Partial<WikidataImportOptions> = {}) =>
    importWikidata({
      sql, client: new WikidataClient({ apiUrl: wikidata.apiUrl, clock: fastClock }), now: () => time, ...more,
    });
  return {
    ...imported, wikidata, items, read,
    item: (number: number) => items.find((entry) => entry.item === madeUpItemId(number))!,
    passDays(days: number) {
      time = new Date(time.getTime() + days * DAY);
    },
    /** The items of the last questions about details. */
    readItems: () => wikidata.asked.map(({ query }) => query).filter(isDetails).map((query) => itemsIn(query).length),
  };
}

const matches = async () =>
  Object.fromEntries(
    (
      await sql<{ key: string; decision: string }[]>`
        select replace(e.external_id, 'Q9000000', '') || ' is ' || g.igdb_id as key, e.decision from external_ids e
        join games g on g.id = e.game_id where e.source = 'wikidata' order by 1`
    ).map(({ key, decision }) => [key, decision]),
  );
const gameId = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
const pageOf = async (igdbId: number) => {
  const found = await getGame(sql, await gameId(igdbId));
  if (found?.found !== "page") throw new Error("no page");
  return found.page;
};
const search = async (text: string) =>
  (await findGames(sql, readCatalogQuery(new URLSearchParams({ q: text })))).games.map((game) => [game.name, game.matchedName]);

describe("OpenCritic and Metacritic", () => {
  test("are never asked for", async () => {
    const { read, wikidata } = await setup();
    await read();
    expect(wikidata.asked.filter(({ query }) => isDetails(query))).toHaveLength(1);
    // OpenCritic, and Metacritic's old path, new path and number.
    for (const { query } of wikidata.asked) expect(query).not.toMatch(/P(?:2864|1712|12054|12078)\b/);
    // Scores are asked for by the magazine that gave them, and those who collect scores are none.
    const [reviews, ...more] = wikidata.asked.filter(({ query }) => query.includes("P444"));
    expect(more).toEqual([]);
    expect(reviews!.query).toMatch(/VALUES \?by \{ (?:wd:Q\d+ )+\}\s+\?statement pq:P447 \?by/);
    expect(/VALUES \?by \{([^}]*)\}/.exec(reviews!.query)![1]).not.toMatch(/Q(?:21039459|150248|40160|131917281|117190337)\b/);
  });

  test("don't get into any table, not even as somebody's official website", async () => {
    const { read } = await setup();
    await read();
    await rebuildAll(sql);
    const tables = await sql<{ name: string }[]>`select tablename as name from pg_tables where schemaname = 'public'`;
    for (const { name } of tables) {
      const [row] = await sql`select count(*)::int as found from ${sql(name)} t where t::text ~* 'forbidden|opencritic|metacritic'`;
      expect([name, row!.found]).toEqual([name, 0]);
    }
  });

  test.each([
    ["https://www.metacritic.com/game/pc/portal-2", false],
    ["https://opencritic.com/game/1/portal-2", false],
    ["https://web.archive.org/web/2020/https://www.metacritic.com/game/portal-2", false],
    ["javascript:alert(1)", false],
    ["https://example.com/\"onclick", false],
    ["https://www.pcgamingwiki.com/wiki/Portal_2", true],
  ])("the address %s is allowed: %s", (url, allowed) => {
    expect(isAllowedUrl(url)).toBe(allowed);
  });
});

test("the program names itself and nobody else", async () => {
  const { read, wikidata } = await setup();
  await read();
  expect(new Set(wikidata.asked.map(({ userAgent }) => userAgent))).toEqual(new Set(["GoodPlay-import/1.0"]));
});

test("matches by the ids both know, and only proposes by name and year", async () => {
  const { read } = await setup();
  await read();
  await rebuildAll(sql);
  expect(await matches()).toEqual({
    "001 is 1": "verified",
    "002 is 2": "verified",
    "004 is 4": "verified",
    "010 is 10": "verified",
    "012 is 12": "candidate", // a series
    "016 is 16": "verified",
    "016 is 17": "rejected", // the edition of 16
    "027 is 27": "candidate", // the name and the year only
  });
});

test("doubts a single id when neither the name nor the year fits", async () => {
  const { read, passDays, item } = await setup();
  item(10).version = 200;
  item(10).labels = { en: "Jackpot Harbor" };
  item(10).claims.P577 = ["1971-01-01T00:00:00Z"];
  await read();
  await rebuildAll(sql);
  expect(await matches()).toMatchObject({ "010 is 10": "candidate" });

  // One name in another language is enough.
  passDays(1);
  item(10).version = 300;
  item(10).labels = { en: "Jackpot Harbor", nl: "Skerry Light" };
  await read();
  await rebuildAll(sql);
  expect(await matches()).toMatchObject({ "010 is 10": "verified" });
});

test("an item with the id of a later version is the original with its name and year", async () => {
  const { read, item } = await setup();
  const remaster = 6;
  item(1).claims.P5794 = [{ value: "a-remaster", number: String(remaster) }];
  delete item(1).claims.P1733;
  await read();
  await rebuildAll(sql);
  expect(await matches()).toMatchObject({ "001 is 1": "verified" });
  expect(await matches()).not.toHaveProperty("001 is 6");
});

test("doubts an id when an unrelated game has exactly the item's name and year", async () => {
  const { read, item } = await setup();
  item(10).labels = { en: "Ashfall Keep", nl: "Skerry Light" };
  item(10).claims.P577 = ["2018-10-04T00:00:00Z"];
  await read();
  await rebuildAll(sql);
  expect(await matches()).toMatchObject({ "001 is 1": "verified", "010 is 10": "candidate" });
});

test("finds games by their names in other languages, but not by a proposed match", async () => {
  const { read } = await setup();
  await read();
  await rebuildAll(sql);
  expect(await search("アッシュフォール")).toEqual([["Ashfall Keep", "アッシュフォール・キープ"]]);
  expect((await search("koboldy na"))[0]).toEqual(["Kart Kobolds", "Koboldy na gokartach"]);
  // An add-on's name leads to its main game.
  expect((await search("Aschenfeste: Die hohle Krone"))[0]).toEqual(["Ashfall Keep", "Aschenfeste: Die hohle Krone"]);
  expect(await search("Luftschiffwetter")).toEqual([]);
});

describe("links", () => {
  test("a game's page gets the ones that IGDB doesn't have", async () => {
    const { read } = await setup();
    await read();
    await rebuildAll(sql);
    expect((await pageOf(1)).wikidataLinks).toEqual([
      { name: "Wikipedia", url: "https://en.wikipedia.org/wiki/Made-up_Ashfall_Keep" },
      { name: "PCGamingWiki", url: "https://www.pcgamingwiki.com/wiki/Made-up:Ashfall_Keep" },
      { name: "Fandom", url: "https://made-up.fandom.com/wiki/Ashfall_Keep" },
      { name: "Humble Store", url: "https://www.humblebundle.com/store/made-up-ashfall-keep" },
    ]);
    // Without an English article the next best language, and never a small Wikipedia.
    expect((await pageOf(2)).wikidataLinks[0]).toEqual({
      name: "Wikipedia in Japanese", url: "https://ja.wikipedia.org/wiki/Made-up_Ashfall_Keep_II",
    });
    expect((await pageOf(27)).wikidataLinks).toEqual([]);
  });

  test("a site that is linked already isn't linked twice", () => {
    const found = [
      { kind: "wikipedia-en", url: "https://en.wikipedia.org/wiki/A" },
      { kind: "official", url: "https://a.example/" },
      { kind: "fandom", url: "https://a.fandom.com/" },
      { kind: "itch", url: "https://a.itch.io/a" },
      { kind: "humble", url: "https://www.humblebundle.com/store/a" },
    ];
    const known = {
      websites: [
        { type: "Wikipedia", url: "https://de.wikipedia.org/wiki/A" },
        { type: "Official Website", url: "http://b.example" },
        { type: "Community Wiki", url: "http://a.wikia.com/wiki/A" },
      ],
      stores: [{ url: "https://b.itch.io/a" }],
    };
    expect(linksToAdd(found, known).map((link) => link.name)).toEqual(["Humble Store"]);
    expect(linksToAdd(found, { websites: [], stores: [] })).toHaveLength(5);
  });
});

describe("a later run", () => {
  test("reads only what changed, and what is new", async () => {
    const { read, item, items, readItems, passDays, wikidata } = await setup();
    expect(await read()).toEqual({ listed: 8, read: 8, ended: "nothing left" });
    passDays(1);
    expect(await read()).toEqual({ listed: 8, read: 0, ended: "nothing left" });

    item(1).version = 101;
    item(1).labels = { en: "Ashfall Keep", it: "Rocca di Cenere" };
    items.push({ item: madeUpItemId(9), version: 5, labels: { en: "The Falconer's Debt" }, claims: { P31: ["Q7889"], P5794: [{ value: "x", number: "9" }] } });
    passDays(1);
    wikidata.asked.length = 0;
    expect(await read()).toMatchObject({ listed: 9, read: 2 });
    expect(readItems()).toEqual([2]);
    await rebuildAll(sql);
    expect((await matches())["009 is 9"]).toBe("verified");
    expect((await search("rocca di cenere"))[0]![0]).toBe("Ashfall Keep");
    expect(await search("アッシュフォール")).toEqual([]);
  });

  test("reads everything again when told to", async () => {
    const { read, readItems, passDays } = await setup();
    await read();
    passDays(0.5);
    expect(await read({ restart: true })).toEqual({ listed: 8, read: 8, ended: "nothing left" });
    expect(readItems()).toEqual([8, 8]);
  });

  test("goes on where a stopped one ended, with the same list", async () => {
    const { read, wikidata } = await setup();
    expect(await read({ limit: 3 })).toEqual({ listed: 8, read: 3, ended: "limit reached" });
    expect(await read()).toEqual({ listed: null, read: 5, ended: "nothing left" });
    expect(wikidata.asked.filter(({ query }) => isDetails(query)).flatMap(({ query }) => itemsIn(query))).toHaveLength(8);
  });

  test("asks again for an item that a lagging server sent in its old version, and still lists what is new", async () => {
    const { read, item, passDays, wikidata } = await setup();
    await read();
    passDays(1);
    wikidata.interfere = (query) => {
      item(1).version = isDetails(query) ? 100 : 101;
      return undefined;
    };
    expect(await read()).toEqual({ listed: 8, read: 1, ended: "nothing left" });
    wikidata.interfere = null;
    item(1).version = 101;
    item(2).version = 101;
    passDays(0.5);
    expect(await read()).toEqual({ listed: 8, read: 2, ended: "nothing left" });
    passDays(0.5);
    expect(await read()).toMatchObject({ read: 0 });
  });

  test("a run stopped in the middle keeps what it stored", async () => {
    const { read, wikidata, passDays } = await setup();
    const stop = new AbortController();
    wikidata.interfere = (query) => {
      if (isDetails(query)) stop.abort();
      return undefined;
    };
    expect(await read({ signal: stop.signal })).toMatchObject({ read: 8, ended: "stopped" });
    wikidata.interfere = null;
    passDays(1);
    expect(await read()).toMatchObject({ read: 0, ended: "nothing left" });
  });

  test("an item that is gone loses its match, and gets it back when it returns", async () => {
    const { read, item, items, passDays } = await setup([...madeUpItems(), ...filler(20)]);
    await read();
    await rebuildAll(sql);
    const [gone] = items.splice(items.indexOf(item(2)), 1);
    passDays(1);
    await read();
    await rebuildAll(sql);
    expect(await matches()).not.toHaveProperty("002 is 2");
    expect((await pageOf(2)).wikidataLinks).toEqual([]);
    items.push(gone!);
    passDays(1);
    await read();
    await rebuildAll(sql);
    expect((await matches())["002 is 2"]).toBe("verified");
  });

  test("a list that lacks many items hides none", async () => {
    const { read, items, passDays } = await setup();
    await read();
    items.splice(0, 5);
    passDays(1);
    await expect(read()).rejects.toThrow("5 of 8 known items are missing");
    expect((await sql`select count(*)::int as n from wikidata_items where removed_at is null`)[0]!.n).toBe(8);
    expect(await read({ trust: true })).toMatchObject({ listed: 3 });
    expect((await sql`select count(*)::int as n from wikidata_items where removed_at is null`)[0]!.n).toBe(3);
  });

  test("an answer that lacks many critics' scores takes none away, and its list doesn't count", async () => {
    const { read, item, passDays } = await setup();
    item(1).reviews = Array.from({ length: 9 }, (_, index) => ({ by: "Q207708", score: `${index + 1}/10` }));
    const [scores, lists] = [async () => (await sql`select from wikidata_reviews`).length, async () => (await sql`select from wikidata_lists`).length];
    await read();
    expect([await scores(), await lists()]).toEqual([9, 1]);
    item(1).reviews!.length = 4;
    passDays(1);
    await expect(read()).rejects.toThrow("Of 9 reviews by magazines Wikidata sent only 4.");
    expect([await scores(), await lists()]).toEqual([9, 1]);
    await read({ trust: true });
    expect([await scores(), await lists()]).toEqual([4, 2]);
  });
});

describe("awards", () => {
  const awardsOfPage = async () => {
    await rebuildAll(sql);
    return (await pageOf(1)).awards;
  };

  test("are the ones we name, the one for the whole game first, and none from long before the game", async () => {
    const { read } = await setup();
    await read();
    expect(await awardsOfPage()).toEqual({
      won: [
        { what: "Game of the Year", by: "The Game Awards", year: 2018 },
        { what: "Best Game", by: "BAFTA Games Awards", year: 2019 },
        { what: "Best Narrative", by: "The Game Awards", year: 2018 },
      ],
      more: 0, url: `https://www.wikidata.org/wiki/${madeUpItemId(1)}#P166`,
    });
  });

  test("six are shown and the others counted, and a game is the best of one year only", async () => {
    const { read, item } = await setup();
    const [narrative, action, indie, music, direction, community, best] = ["Q104117223", "Q104117238", "Q104117232", "Q104117225", "Q104117222", "Q104117231", "Q78762377"] as const;
    item(1).awards = [
      ...[narrative, action, indie, music, direction].map((award) => ({ award, date: "2018-12-06T00:00:00Z" })),
      ...["2019", "2020"].map((year) => ({ award: community, date: `${year}-12-06T00:00:00Z` })),
      ...["2018", "2019"].map((year) => ({ award: best, date: `${year}-01-01T00:00:00Z` })),
    ];
    await read();
    const awards = await awardsOfPage();
    expect(awards!.won[0]).toEqual({ what: "Game of the Year", by: "The Game Awards", year: 2019 });
    expect(awards!.won).toHaveLength(6);
    expect(awards!.more).toBe(2);
  });

  test("an answer that lacks many takes none away", async () => {
    const { read, item, passDays } = await setup();
    item(1).awards = Array.from({ length: 9 }, (_, index) => ({ award: "Q104117231", date: `20${19 + index}-12-06T00:00:00Z` }));
    await read();
    item(1).awards!.length = 4;
    passDays(1);
    await expect(read()).rejects.toThrow("Of 9 awards Wikidata sent only 4.");
    expect(await sql`select from wikidata_awards`).toHaveLength(9);
  });
});

/** Items about nothing, so that one missing item is a small share. */
const filler = (count: number): MadeUpItem[] =>
  Array.from({ length: count }, (_, index) => ({
    item: madeUpItemId(500 + index), version: 1, labels: { en: `Filler ${index}` }, claims: { P31: ["Q7889"] },
  }));

describe("when Wikidata has trouble", () => {
  test("waits as long as it is told to, then goes on", async () => {
    const { read, wikidata } = await setup();
    let refusals = 0;
    wikidata.interfere = () => (refusals++ < 2 ? { status: 429, headers: { "retry-after": "20" } } : undefined);
    const start = performance.now();
    expect(await read()).toMatchObject({ read: 8 });
    // The clock runs a hundred times faster here.
    expect(performance.now() - start).toBeGreaterThan(400);
  });

  test("ends when it is told to wait for long", async () => {
    const { read, wikidata } = await setup();
    wikidata.interfere = () => ({ status: 429, headers: { "retry-after": "3600" } });
    await expect(read()).rejects.toThrow("wait 60 minutes");
    expect(wikidata.asked).toHaveLength(1);
  });

  test("asks for fewer items when an answer breaks off, and stores all of them", async () => {
    const { read, wikidata, readItems } = await setup([...madeUpItems(), ...filler(40)]);
    wikidata.interfere = (query) => (isDetails(query) && itemsIn(query).length > 24 ? "break off" : undefined);
    expect(await read()).toMatchObject({ read: 48, ended: "nothing left" });
    expect(readItems()).toEqual([48, 48, 24, 24]);
  });
});

test("an import from IGDB leaves Wikidata's matches alone", async () => {
  const { read, options } = await setup();
  await read();
  await rebuildAll(sql);
  const before = await matches();
  await importAll(options({ now: () => new Date("2026-12-05T00:00:00Z") }));
  expect(await matches()).toEqual(before);
});

test("a person's decision holds in every rebuild", async () => {
  const { read } = await setup();
  await read();
  await rebuildAll(sql);
  const decide = async (number: number, igdbId: number, decision: "verified" | "rejected") =>
    sql.begin(async (tx) =>
      decideWikidataMatch(tx, { item: madeUpItemId(number), gameId: await gameId(igdbId), decision, reason: "I looked", at: new Date() }),
    );
  await decide(27, 27, "verified");
  await decide(1, 1, "rejected");
  await decide(16, 17, "verified");
  for (let run = 0; run < 2; run += 1) {
    await rebuildAll(sql);
    expect(await matches()).toMatchObject({
      "027 is 27": "verified", "001 is 1": "rejected", "016 is 17": "verified", "016 is 16": "rejected",
    });
  }
  expect(await search("Luftschiffwetter")).toEqual([["Zeppelin Weather", "Luftschiffwetter"]]);
  expect(await search("アッシュフォール")).toEqual([]);
});

describe("which game an item is", () => {
  const claim = (changes: Partial<ItemClaim>): ItemClaim => ({
    item: "Q1", gameId: 1, mainGameId: changes.gameId ?? 1, isGame: true, byIgdb: true, bySteam: false, sameName: true,
    looksDifferent: false, hasNamesake: false, byVersion: false, isOriginal: true, decidedByPerson: null, ...changes,
  });
  const settle = (...claims: Partial<ItemClaim>[]) => {
    const full = claims.map(claim);
    const judged = settleItemClaims(full);
    return full.map((entry) => judged.get(entry)?.decision);
  };

  test.each([
    ["one id, though the name differs", [{ sameName: false }], ["verified"]],
    ["one id, but no common name and years between them", [{ sameName: false, looksDifferent: true }], ["candidate"]],
    ["both ids, though name and year differ", [{ sameName: false, looksDifferent: true, bySteam: true }], ["verified"]],
    ["only Steam's id", [{ byIgdb: false, bySteam: true }], ["verified"]],
    ["one id, while another game has exactly its name and year", [{ hasNamesake: true }], ["candidate"]],
    ["both ids, while another game has exactly its name and year", [{ hasNamesake: true, bySteam: true }], ["verified"]],
    ["both ids of a version, while another game has exactly its name and year", [{ hasNamesake: true, bySteam: true, isOriginal: false }], ["candidate"]],
    ["the id of a game, while a version of another one leads there too", [{}, { item: "Q2", byIgdb: false, byVersion: true }], ["verified", "candidate"]],
    ["the ids of a game and a collector's edition", [{}, { gameId: 2, sameName: false }], ["verified", "rejected"]],
    ["the ids of a game and its port, with one name", [{ gameId: 2, isOriginal: false }, {}], ["rejected", "verified"]],
    ["the ids of a game and an edition folded under it", [{ gameId: 2, mainGameId: 1 }, {}], ["rejected", "verified"]],
    ["the ids of two games, one confirmed by Steam", [{}, { gameId: 2, bySteam: true }], ["rejected", "verified"]],
    ["the ids of two games and nothing to tell them apart", [{}, { gameId: 2 }], ["candidate", "candidate"]],
    ["Steam's id of another version, and the right name", [{}, { gameId: 2, byIgdb: false, bySteam: true }], ["verified", "rejected"]],
    [
      "ids that contradict each other, and another name",
      [{ sameName: false }, { gameId: 2, byIgdb: false, bySteam: true, sameName: false }], ["candidate", "candidate"],
    ],
    ["two items for one game, one with its name", [{ sameName: false }, { item: "Q2" }], ["candidate", "verified"]],
    ["two items for one game and nothing to tell them apart", [{}, { item: "Q2" }], ["candidate", "candidate"]],
    ["an item that is no game", [{ isGame: false }], ["candidate"]],
  ] satisfies [string, Partial<ItemClaim>[], string[]][])("with %s", (_, claims, decisions) => {
    expect(settle(...claims)).toEqual(decisions);
  });
});
