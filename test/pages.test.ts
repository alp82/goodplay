import { beforeAll, describe, expect, onTestFinished, test, vi } from "vitest";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();
let request: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  request = await openSite(sql);
}, 60_000);

const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
/** What a reader sees: no tags, no scripts, single spaces. */
async function textOf(path: string, headers: Record<string, string> = {}): Promise<string> {
  const html = await (await request(path, { headers })).text();
  return html
    .slice(html.indexOf("<body"))
    .replace(/<script.*?<\/script>/gs, " ")
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
}

describe("every page", () => {
  const IGDB_CREDIT = '<a href="https://www.igdb.com/">IGDB.com</a>';

  test.each(["/", "/games", "/games?q=nothing-like-this", "/feel?more=weather.storm", "/about", "/game/1-ashfall-keep"])(
    "%s credits IGDB with a link and says that the data is made up",
    async (path) => {
      const html = await (await request(path)).text();
      expect(html).toContain(IGDB_CREDIT);
      expect(html).toContain("None of these games or scores are real");
    },
  );

  test("an unknown page credits IGDB too", async () => {
    const response = await request("/no-such-page");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain(IGDB_CREDIT);
  });

  test("says its title to a screen reader when it opens without a reload", async () => {
    expect(await (await request("/games")).text()).toContain('<output class="visually-hidden arrival">');
  });

  test("links to Steam and IGDB are open to search engines, as Steam's terms ask", async () => {
    const html = await (await request(`/game/${await idOf(1)}-ashfall-keep`)).text();
    expect(html).not.toContain("nofollow");
  });
});

describe("a game's page", () => {
  test("shows the score, every source with its count and link, and Steam's credit beside it", async () => {
    const path = `/game/${await idOf(1)}-ashfall-keep`;
    const text = await textOf(path);
    expect(text).toMatch(/Score \d\d made up/);
    expect(text).toContain("84.2 of 100 from 31 critic reviews");
    expect(text).toContain("86.5 of 100 from 912 ratings");
    expect(text).toMatch(/\d\d% of 12,768 reviews are positive \d\d% of 63\d in the last 90 days \d\d% of 3\d\d on Steam Deck/);
    expect(text).toMatch(/Awards.* Game of the Year The Game Awards 2018 Best Game BAFTA Games Awards 2019 Best Narrative The Game Awards 2018 From Wikidata/);
    expect(text).toContain("not affiliated with or endorsed by Valve");
    const html = await (await request(path)).text();
    expect(html).toContain('href="https://store.steampowered.com/app/4000000001/"');
    expect(html).toContain('href="https://example.com/made-up-games/ashfall-keep"');
  });

  test("says below the score with whom one plays, in the reader's language, and from what age", async () => {
    const path = `/game/${await idOf(22)}-two-doors-down`;
    const german = await textOf(path, { "accept-language": "de-DE,de;q=0.9,en;q=0.8" });
    expect(german).toContain("Alone Together 2 on one screen or online In German texts voices in English 2 other languages 12 Ages 12+ USK");
    expect(await textOf(path, { "accept-language": "en-US" })).toContain("In English voices and texts 2 other languages T Ages 13+ ESRB");
    expect(await textOf(path, { "accept-language": "ja" })).toContain("No Japanese known 3 other languages 12 Ages 12+ PEGI");
    expect(german).toMatch(/Facts .* Voices in English Texts in English French German/);
    expect((await request(path)).headers.get("vary")).toContain("Accept-Language");
  });

  test("says opponents by their number, and nothing where nothing is known", async () => {
    expect(await textOf(`/game/${await idOf(16)}-kart-kobolds`)).toContain("Alone Against each other up to 4 on one screen up to 12 online In English texts voices in Japanese");
    expect(await (await request(`/game/${await idOf(19)}-hexagonal-bees`)).text()).not.toContain("How to play it");
  });

  test("links what only Wikidata knows, under Elsewhere", async () => {
    const html = await (await request(`/game/${await idOf(1)}-ashfall-keep`)).text();
    const elsewhere = html.slice(html.indexOf("<h2>Elsewhere</h2>"));
    expect(elsewhere).toContain('<a href="https://en.wikipedia.org/wiki/Made-up_Ashfall_Keep">Wikipedia</a>');
    expect(elsewhere).toContain('<a href="https://www.pcgamingwiki.com/wiki/Made-up:Ashfall_Keep">PCGamingWiki</a>');
    expect(elsewhere).toContain('<a href="https://www.wikidata.org/">Wikidata</a>');
  });

  test("doesn't mention Steam's data when it shows none", async () => {
    const text = await textOf(`/game/${await idOf(16)}-kart-kobolds`);
    expect(text).toContain("Where the score comes from made up");
    expect(text).not.toContain("Steam Web API");
  });

  test.each([
    [9, "Only players so far", "No reviews yet"],
    [6, "Only players so far", "Too few reviews for a score (2 reviews)"],
    [26, "Only critics so far", "No votes yet"],
    [21, "Too few votes", "Too few votes for a score (3 votes)"],
    [19, "No score yet", "Neither critics nor players have rated this game yet"],
  ])("says what is missing for game %i", async (igdbId, headline, detail) => {
    const [game] = await sql<{ id: number; slug: string }[]>`select id, slug from games where igdb_id = ${igdbId}`;
    const text = await textOf(`/game/${game!.id}-${game!.slug}`);
    expect(text).toContain(headline);
    expect(text).toContain(detail);
  });

  test("stands in front of the game's wide picture, and keeps the glow of its cover without one", async () => {
    const id = await idOf(1);
    const page = async () => (await request(`/game/${id}-ashfall-keep`)).text();
    expect(await page()).not.toContain('class="scene"');
    await sql`update games set scene_image_id = 'made-up-scene', scene_kind = 'banner', scene_width = 1920, scene_height = 620 where id = ${id}`;
    const html = await page();
    expect(html).toContain("/pictures/1080p/made-up-scene.jpg");
    // It has 1920 pixels, so nobody is sent the size for more.
    expect(html).not.toContain("/pictures/1080p_2x/made-up-scene");
    await sql`update games set scene_image_id = null, scene_kind = null, scene_width = null, scene_height = null where id = ${id}`;
  });

  test("an edition's address leads to its main game, and an old name to the new one", async () => {
    const main = `/game/${await idOf(1)}-ashfall-keep`;
    const edition = await request(`/game/${await idOf(3)}`);
    expect([edition.status, edition.headers.get("location")]).toEqual([302, main]);
    const renamed = await request(`/game/${await idOf(1)}-old-name`);
    expect([renamed.status, renamed.headers.get("location")]).toEqual([301, main]);
  });

  test.each(["/game/999999", "/game/abc", "/game/99999999999999"])("%s is a 404", async (path) => {
    expect((await request(path)).status).toBe(404);
  });
});

describe("whose scores count", () => {
  test.each(["/", "/games", "/top-games", "/feel?more=weather.storm", "/game/1-ashfall-keep"])("%s lets you pick critics, both or players", async (path) => {
    const html = await (await request(path)).text();
    expect(html).toMatch(/aria-current="[^"]+"[^>]*>(?:(?!<\/a>).)*Both/s);
    expect(html).toContain("side=critics");
    expect(html).toContain("side=players");
  });

  test("stays picked in every link and form that leads to other games", async () => {
    const html = await (await request("/top-games?side=critics")).text();
    expect(html).toMatch(/<input[^>]* name="side"[^>]* value="critics"/);
    expect(html.match(/href="\/top-games[^"]*sort=[^"]+"/g)!.filter((link) => !link.includes("side=critics"))).toEqual([]);
    const games = html.match(/href="\/game\/[^"]+"/g)!;
    expect(games.length).toBeGreaterThan(10);
    expect(games.filter((link) => !link.includes("side=critics"))).toEqual([]);
  });

  test("survives the way from an old address to the new one", async () => {
    const renamed = await request(`/game/${await idOf(1)}-old-name?side=players`);
    expect(renamed.headers.get("location")).toBe(`/game/${await idOf(1)}-ashfall-keep?side=players`);
  });

  test("survives the way from a game that IGDB had twice to the one that it became", async () => {
    const [into, gone] = [await idOf(1), 9_000_001];
    await sql`insert into games (id, igdb_id, name, slug, type_id, imported_at, removed_at, became_igdb_id) overriding system value
      values (${gone}, ${gone}, 'Ashfall Keep', 'ashfall-keep--1', 0, now(), now(), 1)`;
    const merged = await request(`/game/${gone}-ashfall-keep--1?side=players`);
    expect([merged.status, merged.headers.get("location")]).toEqual([301, `/game/${into}-ashfall-keep?side=players`]);
  });
});

test("all games ask with whom one plays and say how many there are, and the start page keeps what was said", async () => {
  const [start, games] = await Promise.all(["/?play=two-on-one-screen", "/games"].map(async (path) => (await request(path)).text()));
  expect(start).toMatch(/<form[^>]* action="\/feel".*?<select[^>]* name="play".*?<option value="two-on-one-screen" selected="">Two on one screen<\/option>/s);
  expect(games).toMatch(/<form[^>]* action="\/games".*?<noscript>.*?<select[^>]* name="play".*?<option value="two-on-one-screen">Two on one screen \(3\)<\/option>/s);
});

describe("the catalog", () => {
  test("says how many games there really are, on the start page and above all of them", async () => {
    const [before] = await sql<{ games: number }[]>`select games from catalog_counts`;
    onTestFinished(async () => void (await sql`update catalog_counts set games = ${before!.games}`));
    await sql`update catalog_counts set games = 352481`;
    expect(await textOf("/")).toContain("All 352,481 games");
    const all = await textOf("/games");
    expect(all).toContain("352,481 games");
    expect(all).not.toContain("More than");
    expect(await textOf("/games?from=1980")).not.toContain("352,481");
  });

  test("keeps the filters in the form and in the links to other pages", async () => {
    const html = await (await request("/top-games?from=1980&sort=newest")).text();
    expect(html).toMatch(/<input[^>]* name="from"[^>]* value="1980"/);
    expect(html).toMatch(/<option value="newest" selected="">/);
    expect(html).toContain("/top-games?from=1980&amp;page=2&amp;sort=newest");
  });

  test("narrows to a platform", async () => {
    const html = await (await request("/games?platform=pc-microsoft-windows&from=1990")).text();
    expect(html).toMatch(/<option value="pc-microsoft-windows" selected="">/);
    expect(html).toContain("20 games");
  });

  test("finds games for two on one screen, and Top games says at its top that there may be more", async () => {
    const html = await (await request("/games?play=two-on-one-screen")).text();
    expect(html).toMatch(/<button[^>]* aria-label="With whom: Two on one screen"/);
    expect(html).toMatch(/<h1[^>]*>For two on one screen<\/h1>/);
    expect(html).toMatch(/<option value="four-online">Four online \(\d+\)<\/option>/);
    expect(await textOf("/top-games?play=two-on-one-screen")).toMatch(/3 games and \d+ perhaps/);
    expect(await (await request("/top-games?play=two-on-one-screen")).text()).toContain('href="/top-games?play=two-on-one-screen&amp;perhaps=1"');
  });

  test("shows the games of which nobody knows as a list of their own, with a way back", async () => {
    const html = await (await request("/top-games?play=two-on-one-screen&perhaps=1&side=critics")).text();
    expect(html).toMatch(/<h1[^>]*>.*perhaps for two on one screen/i);
    expect(html).toMatch(/<input[^>]* name="perhaps"[^>]* value="1"/);
    expect(html).toMatch(/<a href="\/top-games\?play=two-on-one-screen&amp;side=critics"[^>]*>3(?:<!-- -->| )*for sure<\/a>/);
  });

  test("leads on where nothing is known for sure, and can give the wish back", async () => {
    const html = await (await request("/top-games?play=four-on-one-screen&genre=adventure")).text();
    expect(html).toMatch(/<a href="\/top-games\?play=four-on-one-screen&amp;genre=adventure&amp;perhaps=1"[^>]*>\d+(?:<!-- -->| )*perhaps<\/a>/);
    expect(await textOf("/top-games?play=four-on-one-screen&genre=adventure")).toMatch(/Nothing is all of that\. \d+ perhaps or \d+ without \w+/);
    // They hang below, and nobody stands in front of an empty wall.
    expect(html).toContain("data-game=");
  });

  test("says years as one would", async () => {
    const heading = async (years: string) => /<h1[^>]*>(.*?)<\/h1>/.exec(await (await request(`/games?${years}`)).text())?.[1];
    expect(await heading("from=2018&to=2018")).toBe("Games of 2018");
    expect(await heading("from=1990&to=1999")).toBe("1990 to 1999");
    expect(await heading("from=1990")).toBe("Since 1990");
    expect(await heading("to=1999")).toBe("Until 1999");
  });

  test("shows the first games with their scores while somebody types a name", async () => {
    const named = async (text: string) => (await request(`/games/named?q=${text}`)).json() as Promise<{ games: Record<string, unknown>[]; total: number }>;
    const { games, total } = await named("ashfall+keep");
    expect(games[0]).toMatchObject({ name: "Ashfall Keep", releaseYear: 2018, combined: expect.any(Number), scoreState: "complete" });
    expect(games[0]).not.toHaveProperty("rank");
    expect(total).toBeGreaterThanOrEqual(games.length);
    expect((await named("e")).games).toEqual([]);
  });

  test("lets a line end between a name and its year", async () => {
    // With the space inside of the year, Firefox takes both for one word and breaks it anywhere.
    expect(await (await request("/games")).text()).toMatch(/<\/bdi> <small class="game-year">\d{4}<\/small>/);
  });

  test("shows a filter it doesn't know by the word in the address", async () => {
    const html = await (await request("/games?genre=no-such-genre")).text();
    expect(html).toMatch(/<button[^>]*>no-such-genre<\/button>/);
    expect(html).toContain('<option value="no-such-genre" selected="">no-such-genre</option>');
  });

  test("keeps the year out of a name that runs from right to left, and names the language of Japanese", async () => {
    const id = await idOf(1);
    const [{ name }] = await sql<[{ name: string }]>`select name from catalog where game_id = ${id}`;
    const pageFor = async (other: string) => {
      await sql`update catalog set name = ${other} where game_id = ${id}`;
      return (await request(`/game/${id}-ashfall-keep`)).text();
    };
    try {
      expect(await pageFor("ريد ديد")).toContain('<bdi class="other-letters">ريد ديد</bdi>');
      expect(await pageFor("ゼルダの伝説")).toContain('<bdi lang="ja" class="other-letters">ゼルダの伝説</bdi>');
    } finally {
      await sql`update catalog set name = ${name} where game_id = ${id}`;
    }
  });

  test("explains an empty result, and quotes the search safely", async () => {
    expect(await textOf("/games?q=xqzzyqvw")).toContain("No game matches");
    const html = await (await request("/games?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E")).text();
    expect(html).not.toContain("<script>alert(1)");
  });
});

test("a monitor learns whether all is well, and nothing else", async () => {
  const answer = async () => {
    const response = await request("/health");
    return [response.status, await response.text(), response.headers.get("cache-control")];
  };
  const clock = vi.spyOn(Date, "now");
  try {
    expect(await answer()).toEqual([200, "ok\n", "no-store"]);
    // Real games need upkeep, and it has never run here.
    await sql`update catalog_origin set origin = 'igdb'`;
    // Whoever asks all the time gets the last answer.
    expect(await answer()).toEqual([200, "ok\n", "no-store"]);
    const now = Date.now();
    clock.mockReturnValue(now + 20_000);
    expect(await answer()).toEqual([503, "not ok\n", "no-store"]);
    await sql`insert into upkeep_runs (state, started_at) values ('done', now())`;
    clock.mockReturnValue(now + 40_000);
    expect(await answer()).toEqual([200, "ok\n", "no-store"]);
    // The audit counts a little too much, also of what grows with the catalog.
    await sql`insert into audits (ran_at, counts) values (now(), '{"games": 11, "prominent": 5000}')`;
    clock.mockReturnValue(now + 60_000);
    expect(await answer()).toEqual([200, "ok\n", "no-store"]);
    // A mend broke the search.
    await sql`insert into audits (ran_at, counts) values (now(), '{"searches": 31}')`;
    clock.mockReturnValue(now + 80_000);
    expect(await answer()).toEqual([503, "not ok\n", "no-store"]);
    await sql`truncate audits`;
    clock.mockReturnValue(now + 100_000);
    expect(await answer()).toEqual([200, "ok\n", "no-store"]);
    // A step fails and fails.
    await sql`insert into upkeep_steps (run_id, step, state, started_at, finished_at, error) select max(r.id), 'rebuild', 'failed', now(), now(), 'made up' from upkeep_runs r, generate_series(1, 3) group by generate_series`;
    clock.mockReturnValue(now + 120_000);
    expect(await answer()).toEqual([503, "not ok\n", "no-store"]);
  } finally {
    clock.mockRestore();
    await sql`update catalog_origin set origin = 'made-up'`;
    await sql`truncate upkeep_runs, audits cascade`;
  }
});

test.each([
  ["/games?q=Ashfall", "critics and players"],
  ["/top-games?sort=popular&side=players", "players"],
  ["/top-games?side=critics", "critics"],
])("the description of %s allows games without a score", async (path, side) => {
  const html = await (await request(path)).text();
  const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1];
  expect(description).toContain(`Scores from ${side} where available.`);
});
