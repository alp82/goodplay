import { beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { getGame } from "../core/catalog/game.ts";
import { migrate } from "../core/db/migrate.ts";
import { importAll } from "../core/igdb/import.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { WikidataClient } from "../core/wikidata/client.ts";
import { importWikidata } from "../core/wikidata/import.ts";
import { importWikipedia, WikipediaClient, type WikipediaImportOptions } from "../core/wikipedia/index.ts";
import { startFakeWikidata } from "../made-up/fake-wikidata.ts";
import { startFakeWikipedia } from "../made-up/fake-wikipedia.ts";
import { type MadeUpItem, madeUpItems } from "../made-up/wikidata.ts";
import { HOOKLINE, type MadeUpArticle, madeUpArticleId, madeUpArticles } from "../made-up/wikipedia.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { ODD_WORDS } from "./support/odd-words.ts";
import { steppedClock, world } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

/** No article is known that breaks the reader, so one with these words in it does. */
const BREAKS = "THIS BREAKS THE READER";
vi.mock("../core/wikipedia/reviews.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("../core/wikipedia/reviews.ts")>();
  const readReviews = (text: string) => {
    if (text.includes(BREAKS)) throw new TypeError("made up");
    return original.readReviews(text);
  };
  return { ...original, readReviews };
});

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60_000;

async function setup(options: { articles?: MadeUpArticle[]; hookline?: MadeUpItem } = {}) {
  const articles = options.articles ?? madeUpArticles();
  const wikipedia = await startFakeWikipedia(articles);
  onTestFinished(() => wikipedia.close());
  const clock = steppedClock();
  let time = new Date("2026-12-02T00:00:00Z");
  const read = (more: Partial<WikipediaImportOptions> = {}) =>
    importWikipedia({
      sql, client: new WikipediaClient({ apiUrl: wikipedia.apiUrl, clock }), now: () => time, ...more,
    });
  return {
    wikipedia, articles, read, clock,
    article: (number: number) => articles.find(({ id }) => id === madeUpArticleId(number))!,
    passDays(days: number) {
      time = new Date(time.getTime() + days * DAY);
    },
    /** How many texts each question asked for. */
    texts: () => wikipedia.asked.flatMap(({ question }) => question.get("pageids")?.split("|").length ?? []),
    /** Everything else that a score needs: the games, and which item each of them is. */
    async withGames() {
      const imported = await world(sql);
      await importAll(imported.options());
      const wikidata = await startFakeWikidata([...madeUpItems(), options.hookline ?? HOOKLINE]);
      onTestFinished(() => wikidata.close());
      await importWikidata({ sql, client: new WikidataClient({ apiUrl: wikidata.apiUrl, clock }), now: () => time });
    },
  };
}

const stored = async (number: number) =>
  (await sql<{ said: string }[]>`
    select reviewer || ' ' || score as said from wikipedia_reviews where page_id = ${madeUpArticleId(number)} order by position`).map(({ said }) => said);
const pageOf = async (igdbId: number) => {
  const [game] = await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`;
  const found = await getGame(sql, game!.id);
  if (found?.found !== "page") throw new Error("no page");
  return found.page;
};
/** Articles about nothing, so that one missing article is a small share. */
const filler = (count: number): MadeUpArticle[] =>
  Array.from({ length: count }, (_, index) => ({ id: madeUpArticleId(500 + index), title: `Filler ${index}`, revision: 1, text: "{{Video game reviews|IGN=7/10}}" }));

test("nothing from Metacritic, GameRankings or OpenCritic gets into any table, and no writer's name", async () => {
  const { read, withGames } = await setup();
  await withGames();
  await read();
  await rebuildAll(sql);
  const tables = await sql<{ name: string }[]>`select tablename as name from pg_tables where schemaname = 'public'`;
  expect(tables.length).toBeGreaterThan(20);
  for (const { name } of tables) {
    const [row] = await sql`select count(*)::int as found from ${sql(name)} t where t::text ~* 'forbidden|opencritic|metacritic|gamerankings'`;
    expect([name, row!.found]).toEqual([name, 0]);
  }
  expect(await stored(1)).toEqual(["IGN 8.8/10", "GamesRadar+ 4.5/5", "Edge Recommended"]);
  expect(await stored(71)).toEqual([]);
  // Nor do numbers that stood beside those names.
  const [numbers] = await sql`select count(*)::int as found from wikipedia_reviews where score ~ '84|83|91|7\\.7|61'`;
  expect(numbers!.found).toBe(0);
  expect(await sql`select score, url from wikidata_reviews order by score`).toEqual([
    { score: "40/40", url: null }, { score: "81%", url: "https://example.com/made-up/generation-4" },
  ]);
});

test("the program names itself and nobody else, and asks at most ten times a minute", async () => {
  const { read, wikipedia, clock } = await setup({ articles: filler(400) });
  const start = clock.now();
  await read();
  expect(new Set(wikipedia.asked.map(({ userAgent }) => userAgent))).toEqual(new Set(["GoodPlay-import/1.0"]));
  expect(wikipedia.asked.length).toBe(10);
  expect(clock.now() - start).toBeGreaterThanOrEqual(9 * (MINUTE / 10));
});

describe("a score from single critics", () => {
  test("counts for a game that IGDB has no critics for, with a link to each review", async () => {
    const { read, withGames } = await setup();
    await withGames();
    await read();
    await rebuildAll(sql);
    const { game, sources, critics } = await pageOf(30);
    expect(critics.from).toEqual([
      { name: "Wikipedia", url: "https://en.wikipedia.org/wiki/Made-up_Hookline%3F" },
      { name: "Wikidata", url: `https://www.wikidata.org/wiki/${HOOKLINE.item}` },
    ]);
    expect(critics.said).toEqual([
      { name: "Génération 4", score: "81%", value: 81, url: "https://example.com/made-up/generation-4" },
      { name: "Play Time", score: "77%", value: 77, url: "https://example.com/made-up/play-time" },
      { name: "1Up.com", score: "B+", value: 86, url: null },
      { name: "Electronic Gaming Monthly", score: "7.5–8.5/10", value: 80, url: null },
      { name: "Famitsu", score: "7–8/10", value: 75, url: null },
    ]);
    expect(sources.find(({ audience }) => audience === "critics")).toMatchObject({
      source: "wikipedia", rawValue: 79.8, scaleMax: 100, votes: 5, urls: ["https://en.wikipedia.org/wiki/Made-up_Hookline%3F"],
    });
    expect(game).toMatchObject({ scoreState: "complete", criticVotes: 5 });
  });

  test("leaves the score to IGDB's critics where those are enough", async () => {
    const { read, withGames } = await setup();
    await withGames();
    await read();
    await rebuildAll(sql);
    const { game, sources, critics } = await pageOf(1);
    expect(game.criticVotes).toBe(31);
    expect(sources.map(({ source, audience }) => `${source} ${audience}`)).not.toContain("wikipedia critics");
    // Still worth reading, and an archived page only where the review is gone from its site.
    expect(critics.said.map(({ name, url }) => [name, url])).toEqual([
      ["GamesRadar+", "https://web.archive.org/web/2019/https://example.com/made-up/radar"],
      ["IGN", "https://example.com/made-up/ign"],
    ]);
  });

  test("is gone when the article loses its table", async () => {
    const { read, withGames, articles, article, passDays } = await setup({ articles: [...madeUpArticles(), ...filler(30)] });
    await withGames();
    await read();
    await rebuildAll(sql);
    articles.splice(articles.indexOf(article(30)), 1);
    passDays(1);
    await read();
    await sql`delete from wikidata_reviews`;
    await rebuildAll(sql);
    expect(await pageOf(30)).toMatchObject({ critics: { said: [], from: [] }, game: { scoreState: "players-only" } });
  });

  test("doesn't count for a game that came out years after what the critics wrote about", async () => {
    const { read, withGames } = await setup({ hookline: { ...HOOKLINE, claims: { ...HOOKLINE.claims, P577: ["1985-01-01T00:00:00Z"] } } });
    await withGames();
    await read();
    await rebuildAll(sql);
    expect((await sql`select decision from external_ids where source = 'wikidata' and external_id = ${HOOKLINE.item}`)[0]!.decision).toBe("verified");
    expect(await pageOf(30)).toMatchObject({ critics: { said: [], from: [] }, game: { scoreState: "players-only" } });
  });
});

describe("a later run", () => {
  test("lists all articles, and reads only what is new or changed", async () => {
    const { read, article, articles, texts, passDays, wikipedia } = await setup();
    expect(await read()).toEqual({ listed: 4, read: 4, unreadable: 0, ended: "nothing left" });
    article(1).revision = 101;
    article(1).text = "{{Video game reviews|IGN=9/10}}";
    articles.push({ id: madeUpArticleId(72), title: "New", revision: 7, text: "{{Video game reviews|IGN=6/10}}" });
    passDays(1);
    wikipedia.asked.length = 0;
    expect(await read()).toEqual({ listed: 5, read: 2, unreadable: 0, ended: "nothing left" });
    expect(texts()).toEqual([2]);
    expect([await stored(1), await stored(72)]).toEqual([["IGN 9/10"], ["IGN 6/10"]]);
  });

  test("goes on where a stopped one ended, with the same list", async () => {
    const { read, texts } = await setup();
    expect(await read({ limit: 3 })).toEqual({ listed: 4, read: 3, unreadable: 0, ended: "limit reached" });
    expect(await read()).toEqual({ listed: null, read: 1, unreadable: 0, ended: "nothing left" });
    expect(texts()).toEqual([3, 1]);
  });

  test("the new reader revisits old revisions once, resuming after each saved batch", async () => {
    const { read, passDays, texts, article } = await setup({ articles: filler(51) });
    await read();
    article(500).text = "{{Video game reviews|IGN=8/10}}";
    article(550).text = "{{Video game reviews|IGN=7/10<ref>OpenCritic</ref>}}";
    await sql`delete from migrations where name = '021_reread_reviews.sql'`;
    await migrate(sql);
    passDays(7);
    expect(await stored(500)).toEqual(["IGN 7/10"]);
    expect(await read({ limit: 50 })).toMatchObject({ read: 50 });
    expect(await stored(500)).toEqual(["IGN 8/10"]);
    expect(await stored(550)).toEqual(["IGN 7/10"]);
    expect(await read()).toMatchObject({ read: 1 });
    expect(await stored(550)).toEqual([]);
    await migrate(sql);
    passDays(7);
    expect(await read()).toMatchObject({ read: 0 });
    expect(texts()).toEqual([50, 1, 50, 1]);
  });

  test("reads everything again when told to", async () => {
    const { read, passDays } = await setup();
    await read();
    passDays(0.5);
    expect(await read({ restart: true })).toMatchObject({ read: 4 });
  });

  test("keeps what it stored when it is stopped in the middle", async () => {
    const { read, wikipedia, passDays } = await setup({ articles: filler(120) });
    const stop = new AbortController();
    wikipedia.interfere = (question) => {
      if (question.has("pageids")) stop.abort();
      return undefined;
    };
    expect(await read({ signal: stop.signal })).toEqual({ listed: 120, read: 50, unreadable: 0, ended: "stopped" });
    wikipedia.interfere = null;
    passDays(0.5);
    expect(await read()).toEqual({ listed: null, read: 70, unreadable: 0, ended: "nothing left" });
  });

  test("a list that lacks many articles hides none", async () => {
    const { read, articles, passDays } = await setup({ articles: [...madeUpArticles(), ...filler(10)] });
    await read();
    articles.splice(0, 6);
    passDays(1);
    await expect(read()).rejects.toThrow("5 of 14 known articles are missing in Wikipedia's list. That is too many to believe");
    expect(await stored(1)).toHaveLength(3);
    // Nothing of that list counts, so the next run asks for a new one.
    passDays(0.1);
    expect(await read({ trust: true })).toEqual({ listed: 9, read: 0, unreadable: 0, ended: "nothing left" });
    expect(await stored(1)).toEqual([]);
  });

  test("asks again on another day for an article that a lagging server sent in its old version", async () => {
    const { read, article, passDays, wikipedia } = await setup();
    await read();
    passDays(1);
    wikipedia.interfere = (question) => {
      article(1).revision = question.has("pageids") ? 100 : 101;
      return undefined;
    };
    expect(await read()).toMatchObject({ read: 1, ended: "nothing left" });
    wikipedia.interfere = null;
    article(1).revision = 101;
    passDays(1);
    expect(await read()).toMatchObject({ read: 1 });
    passDays(1);
    expect(await read()).toMatchObject({ read: 0 });
  });
});

describe("a strange article", () => {
  test("with fields and scores that JavaScript has a meaning for changes no score", async () => {
    const { withGames, read, article, passDays } = await setup();
    await withGames();
    await read();
    await rebuildAll(sql);
    const before = await pageOf(30);
    passDays(1);
    const odd = ODD_WORDS.map((word) => `| ${word} = 1/10\n| ${word}_PS4 = ${word}\n| IGN_${word} = ${word}\n| rev1_${word} = {{${word}|1/10}}\n`).join("");
    article(30).text = article(30).text.replace("| 1UP = B+\n", `| 1UP = B+\n${odd}`);
    article(30).revision += 1;
    expect(await read()).toMatchObject({ read: 1, unreadable: 0, ended: "nothing left" });
    expect(await stored(30)).toContain("IGN constructor");
    await rebuildAll(sql);
    const { game, critics } = await pageOf(30);
    expect([game.critics, game.criticVotes, critics.said]).toEqual([before.game.critics, before.game.criticVotes, before.critics.said]);
  });

  test("that can't be read keeps its reviews and stops none of the others", async () => {
    const { read, articles, passDays } = await setup({ articles: filler(120) });
    await read();
    passDays(1);
    for (const one of articles) [one.revision, one.text] = [2, "{{Video game reviews|IGN=8/10}}"];
    articles[7]!.text += BREAKS;
    const said: string[] = [];
    expect(await read({ log: (message) => said.push(message) })).toMatchObject({ read: 120, unreadable: 1, ended: "nothing left" });
    expect(said).toContain('"Filler 7" can\'t be read and keeps the reviews that it had: made up');
    expect(await sql`select score, count(*)::int as articles from wikipedia_reviews group by score order by score`).toEqual([{ score: "7/10", articles: 1 }, { score: "8/10", articles: 119 }]);
    // Every list asks for it again, until it can be read.
    passDays(1);
    expect(await read()).toMatchObject({ read: 1, unreadable: 1 });
    passDays(1);
    articles[7]!.text = "{{Video game reviews|IGN=9/10}}";
    expect(await read()).toMatchObject({ read: 1, unreadable: 0 });
    expect(await sql`select page_id from wikipedia_reviews where score = '9/10'`).toEqual([{ page_id: articles[7]!.id }]);
  });

  test("is a doubt when there are many of them, and still the others are stored", async () => {
    const { read, articles } = await setup({ articles: filler(120) });
    for (const one of articles.slice(40, 45)) one.text += BREAKS;
    await expect(read()).rejects.toThrow("5 of 120 articles can't be read. They keep the reviews that they had, and all others are stored.");
    expect(await sql`select count(*)::int as articles from wikipedia_reviews`).toEqual([{ articles: 115 }]);
  });
});

describe("when Wikipedia has trouble", () => {
  test("puts an answer together that comes in parts", async () => {
    const { read, wikipedia } = await setup({ articles: [...madeUpArticles(), ...filler(9)] });
    wikipedia.most = { listed: 5, texts: 4 };
    expect(await read()).toEqual({ listed: 13, read: 13, unreadable: 0, ended: "nothing left" });
    expect(await stored(30)).toHaveLength(5);
    expect((await sql`select count(item)::int as items from wikipedia_articles`)[0]!.items).toBe(3);
    expect((await sql`select count(*)::int as n from wikipedia_reviews`)[0]!.n).toBe(3 + 5 + 1 + 9);
  });

  test("waits a minute or as long as it is told to, then goes on", async () => {
    const { read, wikipedia, clock } = await setup();
    const answers = [
      { status: 429 },
      { status: 200, headers: { "retry-after": "150" }, body: JSON.stringify({ error: { code: "maxlag" } }) },
      { status: 200, body: '{"query":{"pages":[{"pageid"' },
    ];
    wikipedia.interfere = () => answers.shift();
    const start = clock.now();
    expect(await read()).toMatchObject({ read: 4 });
    expect(clock.now() - start).toBeGreaterThanOrEqual((60 + 150 + 180) * 1000);
  });

  test("ends when it is refused again and again, and keeps what it has", async () => {
    const { read, wikipedia } = await setup();
    await read({ limit: 2 });
    wikipedia.interfere = () => ({ status: 429 });
    wikipedia.asked.length = 0;
    await expect(read()).rejects.toThrow("refused 6 times");
    expect(wikipedia.asked).toHaveLength(6);
    expect((await sql`select count(read_revision)::int as n from wikipedia_articles`)[0]!.n).toBe(2);
  });

  test.each([
    ["is told to wait for long", { status: 429, headers: { "retry-after": "3600" } }, "wait 60 minutes"],
    ["asked something that Wikipedia doesn't understand", { body: JSON.stringify({ error: { code: "badvalue" } }) }, "badvalue"],
    ["isn't welcome", { status: 403 }, "status 403"],
  ])("ends at once when it %s", async (_, answer, message) => {
    const { read, wikipedia } = await setup();
    wikipedia.interfere = () => answer;
    await expect(read()).rejects.toThrow(message);
    expect(wikipedia.asked).toHaveLength(1);
  });
});
