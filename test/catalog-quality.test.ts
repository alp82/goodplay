import { refreshCatalogScores } from "../core/catalog/rebuild.ts";
import { describe, expect, onTestFinished, test } from "vitest";
import { isOverLimit, gotWorse, keepAudit, runAudit } from "../core/audit/index.ts";
import { LIMITS } from "../core/audit/limits.ts";
import { readFamousGames, readPlatformYears, readSearches } from "../core/audit/lists.ts";
import { CORRECTIONS } from "../core/catalog/corrections.ts";
import { getGame } from "../core/catalog/game.ts";
import { getStartPage } from "../core/catalog/overview.ts";
import { readCatalogQuery } from "../core/catalog/query.ts";
import { chooseEntries, mainNameIn, type Port } from "../core/catalog/same-game.ts";
import { findGames } from "../core/catalog/search.ts";
import type { Feel } from "../core/feel/memory.ts";
import { readCards } from "../core/feel/search.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { rescoreGames } from "../core/scoring/rebuild.ts";
import { rowsOf } from "../core/taste/taste.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
await loadMadeUpCatalog(sql);

const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
async function pageOf(igdbId: number) {
  const lookup = await getGame(sql, await idOf(igdbId));
  if (lookup?.found !== "page") throw new Error(`Game ${igdbId} has no page.`);
  return lookup.page;
}
const find = async (search: Record<string, string>) => (await findGames(sql, readCatalogQuery(new URLSearchParams(search)))).games;

/** A game that is only there for one test, with what it needs. Rebuild after adding it. */
async function addGame(igdbId: number, game: { name: string; type?: number; parent?: number; platforms?: number[]; keywords?: number[]; hypes?: number }): Promise<number> {
  const [row] = await sql<{ id: number }[]>`
    insert into games (igdb_id, name, slug, type_id, parent_igdb_id, platform_ids, keyword_ids, hypes, imported_at)
    values (${igdbId}, ${game.name}, ${`made-up-${igdbId}`}, ${game.type ?? 0}, ${game.parent ?? null}, ${game.platforms ?? []}, ${game.keywords ?? []}, ${game.hypes ?? 0}, now())
    returning id`;
  onTestFinished(async () => {
    await sql`delete from games where id = ${row!.id}`;
    await rebuildAll(sql);
  });
  return row!.id;
}
async function addVotes(gameId: number, source: "igdb" | "steam", audience: "critics" | "players", value: number, votes: number, subject = String(gameId)): Promise<void> {
  const positive = source === "steam";
  await sql`
    insert into observations (game_id, source, audience, subject, measure, raw_value, scale_max, vote_count, url, observed_at, confirmed_at)
    values (${gameId}, ${source}, ${audience}, ${subject}, ${positive ? "positive-share" : "rating"}, ${positive ? (value * votes) / 100 : value},
      ${positive ? votes : 100}, ${votes}, 'https://example.com/', now(), now())`;
}

/** What magazines gave a game, in an article of its own. */
async function addCritics(gameId: number, item: string, scores: string[]): Promise<void> {
  await sql`insert into wikidata_items (item, kind, label, listed_version) values (${item}, 'game', 'Made up', 1)`;
  await sql`
    insert into external_ids (game_id, source, external_id, decision, decided_by, reason, decided_at)
    values (${gameId}, 'wikidata', ${item}, 'verified', 'person', 'Looked at both', now())`;
  await sql`insert into wikipedia_articles (page_id, title, item, listed_revision) values (${gameId}, ${`Made up ${gameId}`}, ${item}, 1)`;
  await sql`
    insert into wikipedia_reviews (page_id, position, reviewer, score)
    select ${gameId}, n, 'Magazine ' || n, score from unnest(${scores}::text[]) with ordinality said(score, n)`;
  onTestFinished(async () => {
    await sql`delete from wikipedia_articles where page_id = ${gameId}`;
    await sql`delete from wikidata_items where item = ${item}`;
  });
}

describe("a port under the name of its game", () => {
  const port = (game: number, of: number, changes: Partial<Port> = {}): Port => ({
    game, name: "Ashfall Keep", known: 0, of, nameOf: "Ashfall Keep", knownOf: 0, folded: false, ...changes,
  });

  test("is that game, however the name is written", () => {
    expect(chooseEntries([port(2, 1, { name: "ASHFALL KEEP!" })])).toEqual([{ game: 2, main: 1, kind: "port" }]);
    expect(chooseEntries([port(2, 1, { name: "Ashfall Keep+" }), port(3, 1, { name: "Ashfall Keep Mobile" })])).toEqual([]);
    expect(chooseEntries([port(2, 1, { name: "★", nameOf: "★" })])).toEqual([]);
  });

  test("stands for the game when it is better known, also for the other ports", () => {
    const found = chooseEntries([port(2, 1, { known: 50, knownOf: 3 }), port(3, 1, { known: 1, knownOf: 3 }), port(4, 2, { knownOf: 50 })]);
    expect(found.toSorted((a, b) => a.game - b.game)).toEqual([1, 3, 4].map((game) => ({ game, main: 2, kind: "port" })));
  });

  test("goes where its game goes when that belongs to another one", () => {
    expect(chooseEntries([port(2, 1, { known: 50, folded: true }), port(3, 2, { known: 90 })]).toSorted((a, b) => a.game - b.game)).toEqual([
      { game: 2, main: 1, kind: "port" }, { game: 3, main: 2, kind: "port" },
    ]);
  });

  test("gives its date to a game that has none, and never makes one older", async () => {
    const [dateless, dated, tooOld] = [
      await addGame(905, { name: "Marsh Clock" }), await addGame(906, { name: "Marsh Clock", type: 11, parent: 905 }),
      await addGame(907, { name: "Ashfall Keep", type: 11, parent: 1 }),
    ];
    await sql`
      insert into releases (igdb_id, game_id, platform_id, date, precision, label)
      values (906, ${dated}, 900, '1999-04-01', 'day', '1 April 1999'), (907, ${tooOld}, 900, '1999-04-01', 'day', '1 April 1999')`;
    await rebuildAll(sql);
    expect(await sql`select release_year from catalog where game_id = ${dateless}`).toEqual([{ release_year: 1999 }]);
    expect((await pageOf(1)).game.releaseYear).toBe(2018);
  });

  test("brings its platforms, its votes and its releases to the one page", async () => {
    const before = await pageOf(1);
    const id = await addGame(900, { name: "Ashfall Keep", type: 11, parent: 1, platforms: [900] });
    await sql`insert into terms (kind, id, name, slug) values ('platform', 900, 'Tin Box', 'tin-box')`;
    onTestFinished(async () => void (await sql`delete from terms where kind = 'platform' and id = 900`));
    await sql`insert into releases (igdb_id, game_id, platform_id, date, precision, label) values (900, ${id}, 900, '1999-04-01', 'day', '1 April 1999')`;
    await addVotes(id, "igdb", "players", 90, 100);
    await rebuildAll(sql);

    expect(await getGame(sql, id)).toMatchObject({ found: "folded", main: { id: await idOf(1) } });
    const { game, facts, sources, releases, folded, versions } = await pageOf(1);
    expect(game).toMatchObject({ name: "Ashfall Keep", releaseYear: 2018 });
    expect(facts.platforms.map(({ name }) => name)).toEqual([...before.facts.platforms.map(({ name }) => name), "Tin Box"].toSorted());
    expect(releases.some(({ label, platforms }) => label === "1 April 1999" && platforms.includes("Tin Box"))).toBe(true);
    expect(sources.find(({ source, audience }) => source === "igdb" && audience === "players")!.votes).toBe(912 + 100);
    expect(folded, "it is no edition of the game, but the game").toEqual(before.folded);
    expect(versions.map(({ name }) => name)).toEqual(before.versions.map(({ name }) => name));
    const found = await find({ q: "ashfall keep" });
    expect(found.filter(({ name }) => name === "Ashfall Keep")).toHaveLength(1);
    expect(found[0]).toMatchObject({ name: "Ashfall Keep", matchedName: null });
    expect((await find({ platform: "tin-box" })).map(({ name }) => name)).toEqual(["Ashfall Keep"]);
  });
});

describe("editions", () => {
  test.each([
    ["Ashfall Keep: Game of the Year Edition", "ashfall keep", "edition"],
    ["Ashfall Keep - The Complete Edition", "ashfall keep", "edition"],
    ["Ashfall Keep: Season Pass", "ashfall keep", "addon"],
    ["Ashfall Keep Demo", "ashfall keep", "addon"],
  ])("%s says which game it belongs to", (name, main, kind) => {
    expect(mainNameIn(name)).toEqual({ main, kind });
  });

  test.each(["Ashfall Keep", "Edition", "Demo", "First Edition", "Tidelock: Below Zero Hour", "Pokémon Gold Version 2"])("%s says nothing", (name) => {
    expect(mainNameIn(name)).toBeNull();
  });

  test("that IGDB files as a game are folded when the same company made both", async () => {
    const [own, others] = [await addGame(901, { name: "Ashfall Keep: Deluxe Edition" }), await addGame(902, { name: "Ashfall Keep: Gold Edition" })];
    await sql`insert into game_companies select ${own}, company_id, true, false, false, false from game_companies where game_id = ${await idOf(1)} and developer`;
    await rebuildAll(sql);
    expect(await getGame(sql, own)).toMatchObject({ found: "folded" });
    expect(await getGame(sql, others)).toMatchObject({ found: "page" });
  });

  test("a bundle of one game and its add-ons is part of that game, and one of two games isn't", async () => {
    const [whole, pass, two] = [
      await addGame(940, { name: "Ashfall Keep: Everything Bundle", type: 3 }), await addGame(941, { name: "Ashfall Keep: Year One", type: 3 }),
      await addGame(942, { name: "Ashfall Keep and a Light", type: 3 }),
    ];
    const [game, addon, other] = await Promise.all([1, 5, 10].map(idOf));
    await sql`
      insert into game_links (game_id, kind, target_igdb_id)
      select id, 'bundle', bundle from unnest(${[game!, addon!, addon!, game!, other!]}::int[], ${[940, 940, 941, 942, 942]}::int[]) held(id, bundle)`;
    onTestFinished(async () => void (await sql`delete from game_links where target_igdb_id between 940 and 942`));
    await rebuildAll(sql);
    expect(await sql`select game_id, main_game_id, kind from foldings where game_id = any(${[whole, pass, two]}::int[]) order by game_id`).toEqual([
      { game_id: whole, main_game_id: game, kind: "edition" }, { game_id: pass, main_game_id: game, kind: "addon" },
    ]);
  });

  test("a better version on the same page of Steam is an edition, and a new game there or one with its own page isn't", async () => {
    const [cut, sequel, apart] = [
      await addGame(945, { name: "Ashfall Keep: Definitive Cut", type: 10, parent: 1 }), await addGame(946, { name: "Ashfall Keep: Next Winter", type: 10, parent: 1 }),
      await addGame(949, { name: "Ashfall Keep: Extended Cut", type: 10, parent: 1 }),
    ];
    await sql`
      insert into external_ids (game_id, source, external_id, decision, decided_by, reason, decided_at)
      select game.id, 'steam', e.external_id, 'candidate', 'rule', 'Made up', now()
      from external_ids e, unnest(${[cut, sequel]}::int[]) game(id) where e.source = 'steam' and e.game_id = ${await idOf(1)}
      union all select ${apart}, 'steam', '4000000949', 'candidate', 'rule', 'Made up', now()`;
    await rebuildAll(sql);
    expect(await sql`select game_id, kind from foldings where game_id = any(${[cut, sequel, apart]}::int[])`).toEqual([{ game_id: cut, kind: "edition" }]);
  });

  test("critics of a port that came out years later say nothing about the game", async () => {
    const [soon, late] = [
      await addGame(947, { name: "Ashfall Keep", type: 11, parent: 1 }), await addGame(948, { name: "Ashfall Keep", type: 11, parent: 1 }),
    ];
    await sql`update games g set first_release_date = main.first_release_date + case g.id when ${late} then 3000 else 100 end from games main where main.igdb_id = 1 and g.id = any(${[soon, late]}::int[])`;
    const votes = async () => (await pageOf(1)).game.criticVotes;
    const before = await votes();
    await addVotes(soon, "igdb", "critics", 80, 7);
    await addVotes(late, "igdb", "critics", 20, 50);
    await rebuildAll(sql);
    expect(await votes()).toBe(before + 7);
  });

  test("the single critics of a port are heard, and named on the page, only where the game has too few of its own", async () => {
    const port = await addGame(950, { name: "Hookline", type: 11, parent: 30 });
    await addCritics(port, "Q800003", Array(6).fill("5/10") as string[]);
    const after = async (days: number) => {
      await sql`update games g set first_release_date = main.first_release_date + ${days}::int from games main where main.igdb_id = 30 and g.id = ${port}`;
      await rebuildAll(sql);
      const { game, critics } = await pageOf(30);
      return { votes: game.criticVotes, named: critics.said.length, from: critics.from[0]!.url };
    };
    const own = { votes: 5, named: 5, from: "https://en.wikipedia.org/wiki/Made-up_Hookline%3F" };
    expect(await after(100)).toEqual(own);
    // Two of its five critics are left.
    const said = await sql`delete from wikipedia_reviews where page_id in (select page_id from wikipedia_articles where title = 'Made-up Hookline?') and position > 0 returning *`;
    onTestFinished(async () => {
      await sql`insert into wikipedia_reviews ${sql(said)}`;
    });
    expect(await after(100)).toEqual({ votes: 6, named: 6, from: `https://en.wikipedia.org/wiki/Made_up_${port}` });
    expect(await after(3000)).toMatchObject({ from: own.from });
  });

  test("bring their Steam reviews to the main game, and keep their IGDB votes", async () => {
    const [main, edition] = [await idOf(1), await idOf(3)];
    const votes = async () => Object.fromEntries((await pageOf(1)).sources.map((said) => [`${said.source} ${said.audience}`, said.votes]));
    const before = await votes();
    await addVotes(edition, "steam", "players", 50, 40_000, "4000000905");
    await addVotes(edition, "igdb", "critics", 10, 500);
    onTestFinished(async () => {
      await sql`delete from observations where game_id = ${edition} and url = 'https://example.com/'`;
      await rebuildAll(sql);
    });
    const scoreOf = async () => (await sql<{ players: number }[]>`select players from game_scores where game_id = ${main}`)[0]!.players;
    const score = await scoreOf();
    await sql.begin(async (tx) => {
      expect(await rescoreGames(tx, [edition], new Date())).toEqual([edition, main]);
    });
    expect(await votes()).toEqual({ ...before, "steam players": before["steam players"]! + 40_000 });
    expect(await scoreOf()).toBeLessThan(score);
  });
});

test("a game that only Steam knows is as popular as one with a vote on IGDB for each 200 of its reviews", async () => {
  const id = await addGame(960, { name: "Quiet Harbour", hypes: 3 });
  await sql`
    insert into external_ids (game_id, source, external_id, decision, decided_by, reason, decided_at)
    values (${id}, 'steam', '4000000960', 'verified', 'person', 'Looked at both', now())`;
  await addVotes(id, "steam", "players", 90, 12_000, "4000000960");
  await rebuildAll(sql);
  expect(await sql`select popularity from catalog where game_id = ${id}`).toEqual([{ popularity: 60 }]);
});

describe("what the source doesn't know or has wrong", () => {
  test("a release that says it is the full one and one that says nothing are one line", async () => {
    const id = await idOf(2);
    await sql`
      insert into releases (igdb_id, game_id, platform_id, status_id, date, precision, label)
      select 910 + place, ${id}, p.id, case when place = 1 then (select id from terms where kind = 'release-status' and name = 'Full Release') end, '1999-04-01', 'day', '1 April 1999'
      from (select id, row_number() over (order by id)::int as place from terms where kind = 'platform' order by id limit 2) p`;
    onTestFinished(async () => void (await sql`delete from releases where igdb_id in (911, 912)`));
    const { releases } = await pageOf(2);
    const lines = releases.filter(({ label }) => label === "1 April 1999");
    expect(lines).toHaveLength(1);
    expect(lines[0]!.platforms).toHaveLength(2);
  });

  test("a game without a date gets the year from Wikidata, unless somebody still waits for it", async () => {
    const [old, awaited] = [await addGame(903, { name: "Lost Lantern" }), await addGame(904, { name: "Found Lantern", hypes: 9 })];
    for (const [id, item] of [[old, "Q800001"], [awaited, "Q800002"]] as const) {
      await sql`insert into wikidata_items (item, kind, label, release_year, igdb_ids, listed_version) select ${item}, 'game', name, 1994, array[igdb_id], 1 from games where id = ${id}`;
    }
    onTestFinished(async () => void (await sql`delete from wikidata_items where item in ('Q800001', 'Q800002')`));
    await rebuildAll(sql);
    expect((await pageOf(903)).game).toMatchObject({ releaseYear: 1994, releaseLabel: "1994" });
    expect((await pageOf(904)).game).toMatchObject({ releaseYear: null });
  });

  test("an erotic game without the theme is found by its whole name only", async () => {
    await addGame(905, { name: "Velvet Drawers", keywords: [847] });
    await rebuildAll(sql);
    const names = async (search: Record<string, string>) => (await find(search)).map(({ name }) => name);
    expect(await names({ q: "velvet drawers" })).toEqual(["Velvet Drawers"]);
    expect(await names({ q: "velvet" })).toEqual([]);
    expect(await names({ q: "velvet", erotic: "1" })).toEqual(expect.arrayContaining(["Velvet Drawers", "Velvet Hours"]));
    expect(await names({})).not.toContain("Velvet Drawers");
  });

  test("a correction wins over the source, and the other name still finds the game", async () => {
    const { igdbId, name } = CORRECTIONS.find((correction) => correction.name) as { igdbId: number; name: string };
    const witness = CORRECTIONS.find((correction) => correction.criticsElsewhere)!.igdbId;
    await sql`update catalog_origin set origin = 'igdb'`;
    onTestFinished(async () => void (await sql`update catalog_origin set origin = 'made-up'`));
    const [wrong, other] = [await addGame(igdbId, { name: "Its Other Name" }), await addGame(witness, { name: "Made Up Twice" })];
    await addVotes(other, "igdb", "critics", 95, 50);
    await addCritics(other, "Q800004", ["8/10", "7/10", "9/10"]);
    await addVotes(wrong, "igdb", "critics", 95, 50);
    await rebuildAll(sql);
    expect((await pageOf(igdbId)).game).toMatchObject({ name, alternativeNames: ["Its Other Name"], criticVotes: 50 });
    expect((await find({ q: "its other name" }))[0]).toMatchObject({ name, matchedName: "Its Other Name" });
    expect((await pageOf(witness)).game).toMatchObject({ criticVotes: 3, scoreState: "critics-only" });
    // Everything a page shows leads to its one address.
    expect((await find({ q: name }))[0]!.slug).toBe((await pageOf(igdbId)).game.slug);
  });

  test("each correction names its game once and says why", () => {
    expect(new Set(CORRECTIONS.map(({ igdbId }) => igdbId)).size).toBe(CORRECTIONS.length);
    const empty = CORRECTIONS.filter(({ why, name, year, criticsElsewhere }) => why.length < 10 || !(name ?? year ?? criticsElsewhere));
    expect(empty).toEqual([]);
  });
});

test("the start page hangs one form of a game, and no more than two parts of a series", async () => {
  const ids = [];
  for (const number of [910, 911, 912]) ids.push(await addGame(number, { name: `Marsh Prince ${number}`, hypes: 90_000 }));
  ids.push(await addGame(913, { name: "Marsh Prince 910 Remastered", type: 9, parent: 910, hypes: 95_000 }));
  await sql`update games set series_ids = '{990}' where id = any(${ids.slice(0, 3)}::int[])`;
  await rebuildAll(sql);
  const { popular } = await getStartPage(sql);
  expect(popular.filter(({ name }) => name.startsWith("Marsh Prince")).map(({ name }) => name)).toEqual([
    "Marsh Prince 910 Remastered", "Marsh Prince 911", "Marsh Prince 912",
  ]);
});

test("a game that became part of another one is still found by whoever saved it", async () => {
  const [main, edition, addon] = await Promise.all([1, 3, 5].map(idOf)) as [number, number, number];
  const cards = await readCards(sql, [main, edition, addon]);
  expect(cards.get(edition)).toEqual({ ...cards.get(main)!, id: edition });
  expect(cards.has(addon)).toBe(false);
  const feel = { prints: { row: new Map([[main, 7]]) } } as Feel;
  expect(await rowsOf(sql, feel, [main, edition, addon])).toEqual(new Map([[main, 7], [edition, 7]]));
});

test("a game that is gone from IGDB leaves the catalog, the search and the counts of the start page", async () => {
  const id = await addGame(930, { name: "Vanishing Heron" });
  await rebuildAll(sql);
  const before = await getStartPage(sql);
  expect(await find({ q: "vanishing heron" })).toHaveLength(1);
  await sql`update games set removed_at = now() where id = ${id}`;
  await rebuildAll(sql);
  expect((await getStartPage(sql)).games).toBe(before.games - 1);
  expect(await find({ q: "vanishing heron" })).toHaveLength(0);
  expect(await getGame(sql, id)).toBeNull();
});

describe("the audit", () => {
  test("doubts a game that is prominent through Steam alone, unless Wikidata names the same app for it", async () => {
    const unconfirmed = async () => (await runAudit(sql)).lines.find(({ key }) => key === "steam-unconfirmed")!.count;
    const before = await unconfirmed();
    const id = await addGame(921, { name: "Loud Only There" });
    await addVotes(id, "steam", "players", 90, 200_000, "990921");
    await sql`
      insert into external_ids (game_id, source, external_id, decision, decided_by, reason, decided_at)
      values (${id}, 'steam', '990921', 'verified', 'person', 'Looked at both', now()), (${id}, 'wikidata', 'Q800921', 'verified', 'person', 'Looked at both', now())`;
    await sql`insert into wikidata_items (item, kind, label, steam_ids, listed_version) values ('Q800921', 'game', 'Loud Only There', '{990922}', 1)`;
    onTestFinished(async () => void (await sql`delete from wikidata_items where item = 'Q800921'`));
    await rebuildAll(sql);
    expect(await unconfirmed()).toBe(before + 1);
    await sql`update wikidata_items set steam_ids = '{990921}' where item = 'Q800921'`;
    expect(await unconfirmed()).toBe(before);
  });

  test("reads lists without a slip", () => {
    const [games, searches] = [readFamousGames(), readSearches()];
    expect(games.length).toBeGreaterThan(600);
    expect(searches.length).toBeGreaterThan(400);
    const kinds = ["game", "remake", "remaster", "expanded", "bundle", "mod", "addon"];
    const slips = games.filter(({ year, kind, steamApp, from }) =>
      !(year >= 1950 && year < 2030) || !kinds.includes(kind) || !/^\d+$/.test(steamApp ?? "1") || from.length === 0);
    expect(slips).toEqual([]);
    expect(searches.filter(({ text, name, year, place }) => !text || !name || !(year > 0) || ![1, 2, 3].includes(place))).toEqual([]);
    // Two games of one name share a text.
    expect(new Set(searches.map(({ text, name, year }) => `${text} ${name} ${year}`)).size).toBe(searches.length);
    expect(readPlatformYears().every(({ platform, year }) => platform > 0 && year > 1950)).toBe(true);
  });

  test("counts everything it has a limit for, and says what got worse since the last time", async () => {
    const first = await runAudit(sql);
    expect(first.comparedWith).toBeNull();
    expect(first.lines.map(({ key }) => key)).toEqual(Object.keys(LIMITS));
    expect(first.lines.every(({ count, before }) => Number.isInteger(count) && before === null)).toBe(true);
    // None of the famous games are among the made-up ones.
    expect(first.lines[0]).toMatchObject({ key: "games", count: readFamousGames().length });
    expect(isOverLimit(first.lines[0]!)).toBe(true);
    await keepAudit(sql, first, new Date());
    onTestFinished(async () => void (await sql`delete from audits`));

    await addGame(920, { name: "Nobody Knows When", hypes: 40 });
    await rebuildAll(sql);
    const second = await runAudit(sql);
    expect(second.comparedWith).toBeInstanceOf(Date);
    const worse = second.lines.filter(gotWorse).map(({ key }) => key);
    expect(worse).toEqual(expect.arrayContaining(["no-year", "known-no-year", "no-cover", "known-no-cover"]));
    expect(second.lines.find(({ key }) => key === "known-no-year")!.examples).toEqual([
      expect.objectContaining({ what: expect.stringContaining("Nobody Knows When") }), ...first.lines.find(({ key }) => key === "known-no-year")!.examples,
    ].slice(0, 5));
  });
});

test("an edition of an add-on and a bundle of that edition are both add-ons", async () => {
  const edition = await addGame(981, { name: "Ashfall Keep Extra" });
  const pack = await addGame(982, { name: "Ashfall Keep Extra Bundle", type: 3 });
  await sql`update games set version_parent_igdb_id = 5 where id = ${edition}`;
  await sql`insert into game_links values (${edition}, 'bundle', 982)`;
  await rebuildAll(sql);
  expect(await sql`select kind from foldings where game_id in (${edition}, ${pack})`).toEqual([{ kind: "addon" }, { kind: "addon" }]);
});

test("a rejected app cannot prove an edition even through a duplicate shop link", async () => {
  const game = await addGame(983, { name: "Ashfall Keep HD", type: 10, parent: 1 });
  await sql`insert into external_ids (game_id, source, external_id, decision, decided_by, reason, decided_at)
    select ${game}, source, external_id, 'rejected', 'person', 'Wrong game', now() from external_ids where game_id = ${await idOf(1)} and source = 'steam'`;
  await sql`insert into websites (game_id, url, trusted) select game_id, 'https://store.steampowered.com/app/' || external_id, true from external_ids where game_id = ${game}`;
  await rebuildAll(sql);
  expect(await getGame(sql, game)).toMatchObject({ found: "page" });
});

test("a port that becomes the main entry cannot revive excluded IGDB critics", async () => {
  const first = await addGame(7425, { name: "Old Puzzle" });
  const port = await addGame(984, { name: "Old Puzzle", type: 11, parent: 7425, hypes: 200 });
  await addVotes(first, "igdb", "critics", 80, 10);
  await sql`update catalog_origin set origin = 'igdb'`;
  onTestFinished(async () => void (await sql`update catalog_origin set origin = 'made-up'`));
  await rebuildAll(sql);
  expect(await getGame(sql, first)).toMatchObject({ found: "folded", main: { id: port } });
  expect((await pageOf(984)).game.criticVotes).toBe(0);
});

test("incremental scores keep the start page counts in step", async () => {
  const id = await addGame(986, { name: "One More" });
  await rebuildAll(sql);
  const counts = async () => (await sql`select "both", critics, players from catalog_counts`)[0]!;
  const before = await counts();
  const refresh = () => sql.begin(async (tx) => refreshCatalogScores(tx, await rescoreGames(tx, [id], new Date())));
  await addVotes(id, "igdb", "critics", 80, 3);
  await addVotes(id, "steam", "players", 90, 10);
  await refresh();
  await refresh();
  expect(await counts()).toEqual({ both: before.both + 1, critics: before.critics + 1, players: before.players + 1 });
  await sql`delete from observations where game_id = ${id}`;
  await refresh();
  expect(await counts()).toEqual(before);
});

test("an interrupted import leaves the published evidence with its score", async () => {
  const id = await addGame(985, { name: "Still Here" });
  await addVotes(id, "igdb", "critics", 80, 10);
  await rebuildAll(sql);
  const before = (await pageOf(985)).sources;
  expect(before).toMatchObject([{ rawValue: 80, votes: 10 }]);
  await sql`update observations set raw_value = 30, vote_count = 20 where game_id = ${id}`;
  expect((await pageOf(985)).sources).toEqual(before);
  await sql`delete from observations where game_id = ${id}`;
  expect((await pageOf(985)).sources).toEqual(before);
  await rebuildAll(sql);
  expect((await pageOf(985)).sources).toEqual([]);
});

test("a score published before source figures were saved still shows its sources", async () => {
  const id = await idOf(1);
  const before = (await pageOf(1)).sources;
  expect(before.some(({ source, urls }) => source === "steam" && urls.length > 0)).toBe(true);
  onTestFinished(async () => void (await rebuildAll(sql)));
  await sql`update game_scores set breakdown = (
    select jsonb_agg(part - '{urls,measure,rawValue,scaleMax}'::text[]) from jsonb_array_elements(breakdown) part
  ) where game_id = ${id}`;
  expect((await pageOf(1)).sources).toEqual(before);
});
