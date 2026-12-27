import { describe, expect, test } from "vitest";
import { CHARTS, movedToCharts } from "../app/charts/address.ts";
import { feelingOf, titleOf } from "../app/charts/title.server.ts";
import { plain } from "../app/charts/title.ts";
import { ROUND_OF_WORDS } from "../app/word-planet/words.ts";
import { bestOfYears, countLeft, passing } from "../core/catalog/charts.ts";
import { catalogPath, readCatalogQuery } from "../core/catalog/query.ts";
import { findWished } from "../core/find/index.ts";
import { madeUpDatabase } from "./support/database.ts";

const sql = await madeUpDatabase();
const read = (address: string) => CHARTS.read(new URLSearchParams(address));

describe("the address", () => {
  test("has the words of a sentence, a few at most, and nothing that is no word", () => {
    expect(read("words=coziness+farming+coziness").words).toEqual(["coziness", "farming"]);
    expect(read("words=a+b+c+d+e+f+g").words).toHaveLength(6);
    expect(read("words=").words).toBeNull();
    expect(read("words=<script>").words).toBeNull();
    expect(CHARTS.write(read("words=coziness+farming&from=2020"))).toBe("/top-games?from=2020&words=coziness+farming");
  });

  test("keeps what the search by feel says beside them", () => {
    const query = read("like=17379&never=feel.fear&more=nonsense&like=-1");
    expect(query.feel).toBe("like=17379&never=feel.fear");
    expect(CHARTS.write(query)).toBe("/top-games?like=17379&never=feel.fear");
  });

  test("begins with the best, and the list of all games with the best known", () => {
    expect(read("").sort).toBe("best");
    expect(read("sort=relevance").sort).toBe("best");
    expect(CHARTS.write(read("sort=popular"))).toBe("/top-games?sort=popular");
    expect(CHARTS.write({ ...readCatalogQuery(new URLSearchParams("sort=best&genre=puzzle")) })).toBe("/top-games?genre=puzzle");
    expect(catalogPath({ ...read("q=zelda"), sort: "relevance" })).toBe("/games?q=zelda");
  });
});

describe("an address of the list that All games had", () => {
  const moved = (address: string) => movedToCharts(readCatalogQuery(new URLSearchParams(address)));
  test("leads to the same games in the same order in Top games", () => {
    expect(moved("sort=best")).toBe("/top-games");
    expect(moved("sort=newest&side=critics")).toBe("/top-games?side=critics&sort=newest");
    expect(moved("page=3")).toBe("/top-games?page=3&sort=popular");
    expect(moved("genre=puzzle&page=2")).toBe("/top-games?genre=puzzle&page=2&sort=popular");
    expect(moved("q=zelda&page=2")).toBe("/top-games?q=zelda&page=2&sort=relevance");
    expect(moved("play=two-online&perhaps=1")).toBe("/top-games?play=two-online&perhaps=1&sort=popular");
  });
  test("stays where the planet shows it", () => {
    for (const address of ["", "genre=puzzle", "q=zelda", "side=players&from=2020"]) expect(moved(address), address).toBeNull();
  });
});

describe("the best of each year", () => {
  test("has a complete score, and is the first of its year in the list", async () => {
    const years = await bestOfYears(sql, read(""));
    expect(years.length).toBeGreaterThan(5);
    expect(years.map(({ year }) => year)).toEqual(years.map(({ year }) => year).toSorted((a, b) => b - a));
    for (const { year, id } of years.slice(0, 4)) {
      const [score] = await sql<{ combined: number | null }[]>`select combined from catalog where game_id = ${id}`;
      expect(score!.combined).not.toBeNull();
      const { games } = await findWished(sql, read(`from=${year}&to=${year}`), { scored: true });
      expect(games[0]!.id).toBe(id);
    }
  });

  test("follows every filter but the year itself", async () => {
    const all = await bestOfYears(sql, read("genre=puzzle"));
    expect(await bestOfYears(sql, read("genre=puzzle&from=2020&to=2020"))).toEqual(all);
    const [one] = all;
    expect((await bestOfYears(sql, read(""), { only: [one!.id] })).map(({ id }) => id)).toEqual([one!.id]);
    expect(await bestOfYears(sql, read(""), { only: [] })).toEqual([]);
  });
});

test("a planet's line says how many games are left", async () => {
  const [{ games: all } = { games: 0 }] = await sql<{ games: number }[]>`select games from catalog_counts`;
  expect(await countLeft(sql, readCatalogQuery(new URLSearchParams()))).toEqual({ count: all, isMore: false });
  const puzzles = await countLeft(sql, readCatalogQuery(new URLSearchParams("genre=puzzle")));
  expect(puzzles.count).toBe((await findWished(sql, readCatalogQuery(new URLSearchParams("genre=puzzle")))).total);
  expect(await countLeft(sql, readCatalogQuery(new URLSearchParams()), { only: [] })).toEqual({ count: 0, isMore: false });
});

test("among some games are those that the filters let through", async () => {
  const { games } = await findWished(sql, read("genre=puzzle"));
  const own = games.map(({ id }) => id);
  expect(new Set(await passing(sql, read("genre=puzzle"), [...own, 1]))).toEqual(new Set(own));
});

test("lists with and without a complete score are all games together, and none is in both", async () => {
  const [all, scored, others] = await Promise.all([undefined, true, false].map((has) => findWished(sql, read("genre=puzzle"), has === undefined ? {} : { scored: has })));
  expect(scored!.total + others!.total).toBe(all!.total);
  expect(scored!.games.every(({ scoreState }) => scoreState === "complete")).toBe(true);
  expect(others!.games.some(({ scoreState }) => scoreState === "complete")).toBe(false);
});

describe("words that no game has together", () => {
  const having: Record<string, number[]> = { farming: [1, 2, 3], coziness: [2, 3, 4], horror: [9] };
  const gamesThatFeel = async ({ words }: { words: string[] | null }) => [1, 2, 3, 4, 9].filter((id) => (words ?? []).every((word) => having[word]!.includes(id)));

  test("let go of the one that leaves most games", async () => {
    const found = await findWished(sql, read("words=farming+coziness+horror"), { gamesThatFeel });
    expect(found.without).toMatchObject({ what: "words", word: "horror", query: { words: ["farming", "coziness"] } });
    expect(found.games.map(({ id }) => id)).toContain(2);
  });
  test("are no games at all when they are no words, or nobody can say it", async () => {
    expect((await findWished(sql, read("words=farming"))).total).toBe(0);
  });
});

describe("the title", () => {
  const options = { genres: [], themes: [], platforms: [{ slug: "switch", name: "Nintendo Switch", games: 1 }] };
  const says = (address: string) => plain(titleOf(read(address), options));

  test("says everything that was chosen as one sentence", () => {
    expect(says("")).toBe("The best games");
    expect(says("words=coziness+building")).toBe("The best cozy games to build things in");
    expect(says("words=coziness+farming&from=2020&to=2020&platform=switch")).toBe("The best cozy games of 2020 on Nintendo Switch with farming");
    expect(says("words=roguelikes&sort=newest")).toBe("The newest roguelikes");
    expect(says("sort=name&words=coziness")).toBe("All cozy games from A to Z");
    expect(says("q=zelda&sort=relevance")).toBe("All games for “zelda”");
    expect(says("play=two-on-one-screen&perhaps=1")).toBe("The best games perhaps for two on one screen");
    expect(says("score=80&sort=popular")).toBe("The most popular games that have 80 and up");
    expect(says("age=12&words=coziness&platform=switch")).toBe("The best cozy games on Nintendo Switch for 12-year-olds");
  });

  test("knows which word says what, so that it can be taken back", () => {
    const parts = titleOf(read("words=coziness+farming"), options).filter(({ word }) => word);
    expect(parts.map(({ text, word }) => [text, word!.slug, word!.area])).toEqual([["cozy", "coziness", "mood"], ["farming", "farming", "building"]]);
  });

  test("has a place for each word of the planet, and none is said twice", () => {
    for (const { slug, text } of ROUND_OF_WORDS) {
      const title = says(`words=${slug}`);
      expect(title, text).toMatch(/^The best \S/);
      expect(title, text).not.toMatch(/\bwith (?:with|in|as|for|on|about) |undefined|  /);
    }
  });

  test("goes on with what a sentence by feel says", () => {
    expect(feelingOf("like=7&less=feel.fear", new Map([[7, "Zelda"]]))).toBe("like Zelda, but less fear");
    expect(feelingOf("lots=feel.coziness", new Map())).toBe("with a lot of coziness");
    expect(feelingOf(null, new Map())).toBe("");
  });
});
