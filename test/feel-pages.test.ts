import { createRequestHandler, type ServerBuild } from "react-router";
import { createServer } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { databaseUrl } from "../core/config.ts";
import { withDatabase } from "../core/db/client.ts";
import { ownWords } from "../app/feel/own-words.server.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
let request: (path: string) => Promise<Response>;

/** Runs the real routes on made-up games with made-up fingerprints, without opening a port. */
beforeAll(async () => {
  await loadMadeUpCatalog(sql);
  const [{ name }] = await sql<[{ name: string }]>`select current_database() as name`;
  process.env.DATABASE_URL = withDatabase(databaseUrl(), name);
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
  afterAll(async () => {
    await (globalThis as { goodplayDatabase?: { end(): Promise<void> } }).goodplayDatabase?.end();
    await vite.close();
  });
  const handle = createRequestHandler((await vite.ssrLoadModule("virtual:react-router/server-build")) as ServerBuild);
  request = (path) => handle(new Request(new URL(path, "http://localhost")));
}, 60_000);

const htmlOf = async (path: string) => (await request(path)).text();
const headingOf = (html: string) => /<h1[^>]*>(.*?)<\/h1>/s.exec(html)![1]!.replace(/<!-- -->/g, "");
/** The games on the wall, by their number. */
const hungIn = (html: string) => [...html.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id));
const linksIn = (html: string) => [...html.matchAll(/href="(\/feel[^"]*)"/g)].map(([, path]) => path!.replaceAll("&amp;", "&"));

describe("finding a game by feel", () => {
  test("starts with a question, a full wall and a few ideas", async () => {
    const html = await htmlOf("/feel");
    expect(headingOf(html)).toBe("What do you feel like playing?");
    expect(hungIn(html).length).toBeGreaterThan(8);
    expect(html).toContain('aria-label="Ideas"');
    // The list of the demo has none of the words that the cards have.
    expect(html).not.toContain('href="/draw"');
    expect((await request("/draw")).status).toBe(404);
    expect(html).toMatch(/games can be found by feel so far/);
  });

  test("says the search as a sentence, and every word in it opens a menu", async () => {
    const html = await htmlOf("/feel?more=weather.storm&never=creatures.bees");
    expect(headingOf(html)).toBe("Storm and no bees");
    for (const word of ["storm", "no bees"]) expect(html).toMatch(new RegExp(`aria-haspopup="menu"[^>]*aria-label="${word}"`));
  });

  test("a bigger word is another search", async () => {
    const [some, lots] = await Promise.all(["more", "lots"].map(async (amount) => hungIn(await htmlOf(`/feel?${amount}=weather.storm`))));
    expect(lots).not.toEqual(some);
  });

  test("goes on after the first page with other games", async () => {
    // Only a few games of one series are listed, and without that rule enough are left for two pages.
    await sql`update games set series_ids = '{}', franchise_ids = '{}'`;
    const first = await htmlOf("/feel?never=weather.seasons.summer");
    expect(hungIn(first)).toHaveLength(24);
    const next = linksIn(first).find((path) => path.includes("page=2"))!;
    expect(next).toBe("/feel?never=weather.seasons.summer&page=2");
    const second = hungIn(await htmlOf(next));
    expect(second.length).toBeGreaterThan(0);
    expect(second.filter((id) => hungIn(first).includes(id))).toEqual([]);
  });

  test("a page that is gone leads to the first one", async () => {
    const response = await request("/feel?more=weather.storm&page=99&side=critics");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/feel?more=weather.storm&side=critics");
  });

  test("a game that is gone leaves the rest of the search", async () => {
    const response = await request("/feel?like=999999999&more=weather.storm&side=critics");
    expect([response.status, response.headers.get("location")]).toEqual([302, "/feel?more=weather.storm&side=critics"]);
  });

  test("hangs only games for the platform and from the years that were chosen", async () => {
    // The platform that most of the judged games are for, and the years around the middle of them.
    const [common] = await sql<{ id: number; slug: string; from: number; to: number }[]>`
      select t.id, t.slug, percentile_disc(0.25) within group (order by c.release_year) as from, percentile_disc(0.75) within group (order by c.release_year) as to
      from fingerprints f join catalog c using (game_id) join terms t on t.kind = 'platform' and t.id = any(c.platform_ids)
      where c.release_year is not null group by t.id, t.slug order by count(*) desc, t.id limit 1`;
    const { id, slug, from, to } = common!;
    for (const search of ["never=creatures.bees&", ""]) {
      const hung = hungIn(await htmlOf(`/feel?${search}platform=${slug}&from=${from}&to=${to}`));
      expect(hung.length).toBeGreaterThan(0);
      const wrong = await sql`
        select game_id from catalog where game_id = any(${hung}::int[]) and not (platform_ids @> array[${id}]::int[] and release_year between ${from} and ${to})`;
      expect(wrong).toEqual([]);
    }
  });

  test("when nothing fits, the filters can be taken away and the words stay", async () => {
    const html = await htmlOf("/feel?more=weather.storm&from=1950&to=1951");
    expect(hungIn(html)).toEqual([]);
    expect(html).toContain("Nobody here but a ghost");
    expect(linksIn(html)).toContain("/feel?more=weather.storm");
  });

  test("the side that was picked stays in every link", async () => {
    const html = await htmlOf("/feel?more=weather.storm&side=players");
    expect(linksIn(html).filter((path) => !path.includes("side=") && path !== "/feel?more=weather.storm")).toEqual([]);
    expect(html).toMatch(/href="\/game\/\d+-[^"]+\?side=players"/);
  });
});

describe("typing", () => {
  const suggest = async (text: string) => (await request(`/feel/suggest?q=${encodeURIComponent(text)}`)).json();

  test("finds games, and those that can be searched by come first", async () => {
    const { games } = (await suggest("ashfall")) as { games: { name: string; known: boolean }[] };
    expect(games.map(({ name }) => name)).toContain("Ashfall Keep");
    expect(games[0]!.known).toBe(true);
    expect(games.map(({ known }) => known)).toEqual(games.map(({ known }) => known).toSorted((a, b) => Number(b) - Number(a)));
  });

  test("finds words of the list", async () => {
    const { aspects } = (await suggest("storm")) as { aspects: { address: string }[] };
    expect(aspects[0]).toMatchObject({ address: "weather.storm" });
  });

  test("understands a whole sentence, with how much of each", async () => {
    const { sentence } = (await suggest("a lot of storm, no bees")) as { sentence: { wishes: unknown[] } };
    expect(sentence.wishes).toEqual([{ key: "weather.storm", label: "storm", amount: "lots" }, { key: "creatures.bees", label: "bees", amount: "never" }]);
  });

  test("a single letter asks nobody", async () => {
    expect(await suggest("a")).toMatchObject({ games: [], aspects: [], sentence: null });
  });
});

describe("a game's own feel", () => {
  const pageOf = async (id: number) => {
    const response = await request(`/game/${id}-x?side=critics`);
    return htmlOf(response.headers.get("location")!);
  };

  test("stands on its page, and each part leads to games that share it", async () => {
    const judged = await sql<{ id: number }[]>`select game_id as id from fingerprints order by game_id`;
    const all = await Promise.all(judged.map(async ({ id }) => ({ id, words: await ownWords(sql, id) })));
    const { id, words } = all.find((own) => own.words.length > 1)!;
    const html = await pageOf(id);
    // Below the name and before the score, because that is what the first screen shows.
    const places = ["<h1", "What it feels like", 'id="score-heading"', "Facts</h2>"].map((part) => html.indexOf(part));
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    expect(places).not.toContain(-1);
    expect(linksIn(html)).toEqual(expect.arrayContaining([`/feel?like=${id}&side=critics`, ...words.slice(0, 1).map(({ key }) => `/feel?lots=${key}&side=critics`)]));
    const { games } = (await (await request(`/feel/games?key=${words[0]!.key}&without=${id}`)).json()) as { games: { id: number }[] };
    expect(games.map((game) => game.id)).not.toContain(id);
  });

  test("is left out where nobody has judged the game yet", async () => {
    const [unknown] = await sql<{ id: number }[]>`
      select game_id as id from catalog c where not exists (select from fingerprints f where f.game_id = c.game_id)
        and not exists (select from fingerprint_families f where f.game_id = c.game_id) order by game_id limit 1`;
    expect(await pageOf(unknown!.id)).not.toContain("What it feels like");
  });
});
