import { beforeAll, describe, expect, onTestFinished, test } from "vitest";
import { atlasOf } from "../app/feel/atlas.server.ts";
import { ownAreas } from "../app/feel/own-areas.server.ts";
import { PLAY_MENU, PLAYS } from "../core/catalog/query.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();
let request: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  request = await openSite(sql);
}, 60_000);

const htmlOf = async (path: string) => (await request(path)).text();
const headingOf = (html: string) => /<h1[^>]*>(.*?)<\/h1>/s.exec(html)![1]!.replace(/<!-- -->/g, "");
/** The games on the wall, by their number. */
const hungIn = (html: string) => [...html.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id));
const countIn = (html: string) => /class="searched">([^/]*)<\/p>/.exec(html)?.[1];
const linksIn = (html: string) => [...html.matchAll(/href="(\/feel[^"]*)"/g)].map(([, path]) => path!.replaceAll("&amp;", "&"));

describe("finding a game by feel", () => {
  test("starts with a question, a full wall and a few ideas", async () => {
    const html = await htmlOf("/");
    expect(headingOf(html)).toBe("What do you feel like playing?");
    expect(hungIn(html).length).toBeGreaterThan(8);
    expect(html).toContain('aria-label="Ideas"');
    // The list of the demo has few of the words that the riddles are made of.
    expect(html).not.toContain('href="/which-game"');
    expect((await request("/which-game")).status).toBe(404);
    for (const name of ["High scores", "Just out"]) expect(html).toContain(`<h2>${name}</h2>`);
  });

  test("a search has the answers alone, and no list of the start page", async () => {
    expect(await htmlOf("/feel?more=weather.storm")).not.toMatch(/High scores|Just out/);
  });

  test.each([["/feel", "/"], ["/feel?side=players", "/?side=players"], ["/feel?play=&platform=&from=&to=", "/"], ["/feel?no-such=word", "/"]])("%s asks for nothing, and is the start page for good", async (path, to) => {
    const response = await request(path);
    expect([response.status, response.headers.get("location")]).toEqual([301, to]);
  });

  test("the start page asks for nothing, whatever stands behind its address", async () => {
    expect(headingOf(await htmlOf("/?more=weather.storm&page=2"))).toBe("What do you feel like playing?");
  });

  test("says how many games fit, and when the others only come closest", async () => {
    expect(countIn(await htmlOf("/feel?more=weather.storm"))).toMatch(/^\d+ of \d+ games fits?\./);
    expect(countIn(await htmlOf("/feel?more=weather.storm&more=creatures.bees&more=make.farming&more=world.places.space"))).toMatch(/come closest\.$/);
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

  test("goes on after the first page in Top games, where all of them are", async () => {
    // Only a few games of one series are listed, and without that rule enough are left for two pages.
    await sql`update games set series_ids = '{}', franchise_ids = '{}'`;
    const first = await htmlOf("/feel?never=weather.seasons.summer");
    expect(hungIn(first)).toHaveLength(24);
    expect(first).toContain('href="/top-games?never=weather.seasons.summer"');
    const pages = await Promise.all([1, 2].map(async (page) => hungIn(await htmlOf(`/top-games?never=weather.seasons.summer&sort=popular&page=${page}`))));
    expect(new Set(pages.flat()).size).toBeGreaterThan(24);
    expect(hungIn(first).filter((id) => !pages.flat().includes(id))).toEqual([]);
  });

  test("an old address of a later page leads to Top games for good", async () => {
    const response = await request("/feel?more=weather.storm&page=99&side=critics");
    expect([response.status, response.headers.get("location")]).toEqual([301, "/top-games?more=weather.storm&side=critics"]);
    expect((await request("/feel?never=weather.storm&page=2")).headers.get("location")).toBe("/top-games?never=weather.storm");
    expect((await request("/feel?page=2")).headers.get("location")).toBe("/top-games?sort=popular");
  });

  test("a game that is gone leaves the rest of the search", async () => {
    const response = await request("/feel?like=999999999&more=weather.storm&side=critics");
    expect([response.status, response.headers.get("location")]).toEqual([302, "/feel?more=weather.storm&side=critics"]);
  });

  test("hangs only games for the platform that was chosen, and says so of one from other years", async () => {
    // The platform that most of the judged games are for, and the years around the middle of them.
    const [common] = await sql<{ id: number; slug: string; from: number; to: number }[]>`
      select t.id, t.slug, percentile_disc(0.25) within group (order by c.release_year) as from, percentile_disc(0.75) within group (order by c.release_year) as to
      from fingerprints f join catalog c using (game_id) join terms t on t.kind = 'platform' and t.id = any(c.platform_ids)
      where c.release_year is not null group by t.id, t.slug order by count(*) desc, t.id limit 1`;
    const { id, slug, from, to } = common!;
    for (const search of ["never=creatures.bees&", ""]) {
      const html = await htmlOf(`${search ? "/feel" : "/"}?${search}platform=${slug}&from=${from}&to=${to}`);
      const hung = hungIn(html);
      expect(hung.length).toBeGreaterThan(0);
      const wrong = await sql<{ platform: boolean; year: number | null }[]>`
        select platform_ids @> array[${id}]::int[] as platform, release_year as year from catalog where game_id = any(${hung}::int[]) and not (platform_ids @> array[${id}]::int[] and release_year between ${from} and ${to})`;
      expect(wrong.filter(({ platform, year }) => !platform || !html.includes(`ut from ${year}`) && !html.includes(`From ${year}`))).toEqual([]);
    }
  });

  test("when nothing from the chosen years fits, the closest are about the same thing and say from when they are", async () => {
    const html = await htmlOf("/feel?more=weather.storm&from=1950&to=1951");
    expect(hungIn(html).length).toBeGreaterThan(0);
    expect(html).toMatch(/Storm, but from \d{4}/);
    expect(html).toMatch(/None of \d+ games has all of it/);
  });

  test("hangs only games for those whom one plays with", async () => {
    const [{ play, fit }] = await sql<[{ play: string; fit: number }]>`
      select play, count(*)::int as fit from fingerprints join catalog using (game_id), unnest(plays) as play
      where play <> 'alone' and play = any(${Object.keys(PLAY_MENU)}::text[]) group by play order by fit desc, play limit 1`;
    for (const search of ["never=creatures.bees&", ""]) {
      const html = await htmlOf(`${search ? "/feel" : "/"}?${search}play=${play}`);
      expect(html).toMatch(new RegExp(`<option value="${play}" selected=""`));
      const hung = hungIn(html);
      expect(hung.length).toBeGreaterThan(0);
      expect(hung.length).toBeLessThanOrEqual(fit);
      expect(await sql`select game_id from catalog where game_id = any(${hung}::int[]) and not ${play} = any(plays)`).toEqual([]);
    }
  });

  test("keeps a larger group from a sentence selected when changing another filter", async () => {
    expect(await htmlOf("/feel?more=weather.storm&play=8-online")).toContain('<option value="8-online" selected="">8 online</option>');
  });

  test("asks on the start page with whom one plays only once that was said", async () => {
    const withWhom = /popovertarget="line-play"/i;
    expect(await htmlOf("/")).not.toMatch(withWhom);
    expect(await htmlOf("/?platform=mac")).not.toMatch(withWhom);
    expect(await htmlOf("/")).not.toContain('name="play"');
    const said = await htmlOf("/?play=two-on-one-screen");
    expect(said).toContain('aria-label="With whom: Two on one screen"');
    expect(said).toContain('aria-label="Without Two on one screen"');
    for (const path of ["/feel?more=weather.storm", "/games", "/top-games"]) expect(await htmlOf(path), path).toMatch(withWhom);
    expect(await htmlOf("/feel?more=weather.storm")).toContain('<option value="team-of-two-online">Team of two online</option>');
  });

  test("when nothing fits, the filters can be taken away and the words stay", async () => {
    const played = await sql<{ play: string }[]>`select distinct unnest(plays) as play from fingerprints join catalog using (game_id)`;
    const nobody = Object.keys(PLAYS).find((play) => played.every((one) => one.play !== play))!;
    const html = await htmlOf(`/feel?more=weather.storm&play=${nobody}`);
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
  test.each(["upcoming", "unreleased", "not out yet"])("%s offers games still to come", async (text) => {
    expect(await suggest(text)).toMatchObject({ sentence: { among: { upcoming: true } } });
  });

  test("finds games, and those that can be searched by come first", async () => {
    const { games } = (await suggest("ashfall")) as { games: { name: string; known: boolean }[] };
    expect(games.map(({ name }) => name)).toContain("Ashfall Keep");
    expect(games[0]!.known).toBe(true);
    expect(games.map(({ known }) => known)).toEqual(games.map(({ known }) => known).toSorted((a, b) => Number(b) - Number(a)));
  });

  test("a game that only another name brings up stays behind, also when it is the one that can be searched by", async () => {
    const [{ id }] = await sql<[{ id: number }]>`select game_id as id from catalog where name = 'Ashfall Keep'`;
    const own = (await sql<{ id: number }[]>`select game_id as id from search_names where kind = 'name' and ' ' || normalized like '% grebe%'`).map((game) => game.id);
    await sql`
      insert into search_names (game_id, source_game_id, kind, name, normalized) values (${id}, ${id}, 'alternative', 'La Forteresse du grebe', 'la forteresse du grebe')`;
    onTestFinished(async () => void (await sql`delete from search_names where normalized = 'la forteresse du grebe'`));
    const { games } = (await suggest("grebe")) as { games: { id: number; known: boolean }[] };
    expect(own).toContain(games[0]!.id);
    expect(games.at(-1)).toMatchObject({ id, known: true });
  });

  test("finds words of the list", async () => {
    const { aspects } = (await suggest("storm")) as { aspects: { address: string }[] };
    expect(aspects[0]).toMatchObject({ address: "weather.storm" });
  });

  test("understands a whole sentence, with how much of each", async () => {
    const { sentence } = (await suggest("a lot of storm, no bees")) as { sentence: { wishes: unknown[] } };
    expect(sentence.wishes).toEqual([{ key: "weather.storm", label: "storm", amount: "lots" }, { key: "creatures.bees", label: "bees", amount: "never" }]);
  });

  test("understands from when and for what a game should be, also when that is all", async () => {
    const among = { play: null, platform: "mac", from: null, to: null };
    expect(await suggest("storm on my mac")).toMatchObject({ sentence: { wishes: [{ key: "weather.storm" }], among, platform: "Mac" } });
    expect(await suggest("mac")).toMatchObject({ sentence: { wishes: [], among } });
    expect(await suggest("made in the 90s")).toMatchObject({ sentence: { wishes: [], among: { play: null, platform: null, from: 1990, to: 1999 } } });
    expect(await suggest("on one couch with my son")).toMatchObject({ sentence: { among: { play: "two-on-one-screen", platform: null, from: null, to: null } } });
    // A single word is offered as one, and this catalog has nothing for a Dreamcast.
    expect(await Promise.all(["storm", "storm on the dreamcast"].map(suggest))).toMatchObject([{ sentence: null }, { sentence: null }]);
  });

  test("offers what it understood where a word fits nothing, and says which word that is", async () => {
    expect(await suggest("storm with a zubbelwutz")).toMatchObject({ sentence: { wishes: [{ key: "weather.storm" }], left: ["zubbelwutz"] } });
    expect(await suggest("zubbelwutz quorfle")).toMatchObject({ sentence: null });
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

  test("leaves working links without scripts and the full set of traits for later", async () => {
    const judged = await sql<{ id: number }[]>`select game_id as id from fingerprints order by game_id`;
    const all = await Promise.all(judged.map(async ({ id }) => ({ id, words: ((await ownAreas(sql, id))?.areas ?? []).flatMap((own) => own.words) })));
    const { id, words } = all.find((own) => own.words.length > 1)!;
    const html = await pageOf(id);
    // One way into Gameplay below the score.
    const places = ["<h1", 'id="score-heading"', 'id="traits"', "Gameplay", "Facts</h2>"].map((part) => html.indexOf(part));
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    expect(places).not.toContain(-1);
    expect(linksIn(html)).toEqual(expect.arrayContaining([`/feel?like=${id}&side=critics`, ...words.slice(0, 1).map(({ key, slug }) => (slug ? `/feel/${slug}?side=critics` : `/feel?lots=${key}&side=critics`))]));
    const body = await (await request(`/feel/atlas/${id}`)).json() as { words: { key: string }[] };
    expect(body.words.map(({ key }) => key)).toEqual(expect.arrayContaining(words.map(({ key }) => key)));
    expect(html).toContain(`Explore all ${body.words.length} traits`);
    expect(html).not.toContain("gp-scene");
    expect(html).not.toContain("gp-rail");
  });

  test("is left out where nobody has judged the game yet", async () => {
    const [unknown] = await sql<{ id: number }[]>`
      select game_id as id from catalog c where not exists (select from fingerprints f where f.game_id = c.game_id)
        and not exists (select from fingerprint_families f where f.game_id = c.game_id) order by game_id limit 1`;
    expect(await pageOf(unknown!.id)).not.toContain('id="traits"');
    expect(await (await request(`/feel/atlas/${unknown!.id}`)).json()).toEqual({ words: [] });
  });

  test("only the words offered for this game can ask for matching covers", async () => {
    const [first] = await sql<{ id: number }[]>`select game_id as id from fingerprints order by game_id limit 1`;
    const id = first!.id;
    const word = (await atlasOf(sql, id))[0]!.key;
    const matches = (keys: string[], page = 0) => request(`/feel/atlas/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys, page }) });
    const answer = await matches([word]);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(await answer.json()).toMatchObject({ games: expect.arrayContaining([expect.objectContaining({ id })]) });
    for (const invalid of [[], [word, word], ["no.such.word"], ["story.ending.happy"], Array<string>(13).fill(word)]) expect((await matches(invalid)).status).toBe(400);
    for (const page of [-1, 0.1, 100000]) expect((await matches([word], page)).status).toBe(400);
  });

  test("a bad id never reaches the database", async () => {
    for (const id of ["0", "no", "1.5", "2147483648"]) expect((await request("/feel/atlas/" + id)).status).toBe(404);
  });
});
