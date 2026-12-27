import { mkdtempSync, readdirSync, rmSync, truncateSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { NETWORK_HEADER } from "../app/account/network.ts";
import { LANDS, ROUND_OF_WORDS, wordAt } from "../app/word-planet/words.ts";
import type { Sheets } from "../core/planet/sheets.ts";
import { LIST, readWordFile } from "../core/word-planet/address.ts";
import { type Order, WordPlanet } from "../core/word-planet/index.ts";
import { workOutOrder } from "../core/word-planet/ordering.ts";
import { EMPTY_FORM, type TasteForm } from "../core/taste/verdicts.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";
import { COPY, madeUpPlanet } from "./support/planet.ts";

const sql = await madeUpDatabase();
const folder = mkdtempSync(join(tmpdir(), "goodplay-words-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const HOME = "https://goodplay.example";

let request: Awaited<ReturnType<typeof openSite>>;
const htmlOf = async (path: string) => (await (await request(path)).text()).replaceAll("<!-- -->", "");
const gamesIn = (html: string) => [...html.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id));
const fileOf = (html: string) => /<link rel="preload" href="(\/planet\/words\/[^"]+)"/.exec(html)?.[1];
const wallOf = async (words: string) => (await (await request(`/planet/words/wall/${words}`)).json()) as { id: number; name: string; place: number | null }[];
const lineOf = async (path: string) => Number(/class="line-count"><b[^>]*>([\d,]+)/.exec(await htmlOf(path))![1]!.replace(",", ""));
async function headOf(path: string) {
  vi.stubEnv("GOODPLAY_SECRET", "x".repeat(32));
  vi.stubEnv("GOODPLAY_URL", HOME);
  const html = await htmlOf(path);
  const find = (pattern: RegExp) => pattern.exec(html)?.[1] ?? null;
  return {
    html, title: find(/<title>([^<]*)<\/title>/), heading: find(/<h1[^>]*>(.*?)<\/h1>/s)?.replaceAll(/<[^>]*>/g, ""),
    canonical: find(/<link rel="canonical" href="([^"]*)"/), robots: find(/<meta name="robots" content="([^"]*)"/), description: find(/<meta name="description" content="([^"]*)"/),
  };
}
afterEach(() => vi.unstubAllEnvs());

beforeAll(async () => {
  await madeUpPlanet(sql);
  process.env.GOODPLAY_PLANET = folder;
  request = await openSite(sql);
  // Until the games of each word are in order, the page is the list.
  await vi.waitUntil(async () => fileOf(await htmlOf("/")), { timeout: 60_000, interval: 500 });
}, 90_000);

test("the page names the file with which the planet begins, and that one stays for good", async () => {
  const answer = await request(fileOf(await htmlOf("/"))!);
  expect(answer.headers.get("cache-control")).toContain("immutable");
  const { counts, places } = readWordFile(await answer.arrayBuffer());
  expect(counts).toHaveLength(ROUND_OF_WORDS.length);
  expect(places.length).toBeGreaterThan(20);
  expect((await request("/planet/words/0123456789abcdef.bin")).status).toBe(404);
});

test("a wall that belongs to another map isn't given out, and the server says which one is the newest", async () => {
  const newest = await request("/planet/words/now");
  expect(newest.headers.get("cache-control")).toBe("no-store");
  const { file, map } = (await newest.json()) as { file: string; map: string };
  expect(file).toBe(fileOf(await htmlOf("/")));
  expect(await wallOf(`make.farming?map=${map}`)).toEqual(await wallOf("make.farming"));
  const other = await request("/planet/words/wall/make.farming?map=map-0123456789abcdef.bin");
  expect([other.status, other.headers.get("cache-control")]).toEqual([409, "no-store"]);
  const covers = await request("/planet/covers", { method: "POST", body: JSON.stringify({ map: "map-0123456789abcdef.bin", tier: 1, who: [0] }), headers: { "Content-Type": "application/json" } });
  expect(covers.status).toBe(409);
});

describe("a word", () => {
  test("has a page of its own that search engines know, with the games that stand on it", async () => {
    const page = await headOf("/feel/farming");
    expect(page).toMatchObject({ title: "Farming: games by feel - GoodPlay", heading: "Farming", canonical: `${HOME}/feel/farming`, robots: null });
    const wall = await wallOf("make.farming");
    expect(gamesIn(page.html).slice(0, 5)).toEqual(wall.slice(0, 5).map(({ id }) => id));
    expect(page.description).toContain(wall[0]!.name.replaceAll("&", "&amp;"));
  });

  test("a word describes only actual matches and counts the same games as the line", async () => {
    const { html, description } = await headOf("/feel/farming");
    const count = /class="line-count"><b[^>]*>([\d,]+)/.exec(html)![1]!;
    expect(description).toContain(`${count} games`);
    expect(description).not.toContain("each with");
    expect(html).toMatch(new RegExp(`class="searched">[^<]*${count} games`));
    const empty = await headOf("/feel/farming?from=2100");
    expect(empty.description).toBe("Farming: 0 games.");
    expect(empty.html).toContain("These come closest.");
  });

  test("shows the same games as the search for it", async () => {
    expect(gamesIn(await htmlOf("/feel/farming"))).toEqual(gamesIn(await htmlOf("/feel?more=make.farming")));
  });

  test("the chart picker only offers revealed covers", async () => {
    expect(await htmlOf("/top-games?words=farming")).toContain("Pick one for me");
    expect(await htmlOf("/top-games?words=twists")).not.toContain("Pick one for me");
  });

  test("that gives an ending away names no game in its description, and hides its covers", async () => {
    const page = await headOf("/feel/twists");
    const games = await wallOf("story.twists");
    expect(games.length).toBeGreaterThan(5);
    expect(games.filter(({ name }) => page.description!.includes(name))).toEqual([]);
    expect(page.description).toMatch(/^Twists: \d+ games/);
    expect(await htmlOf("/feel/farming")).not.toContain("list-eye");
  });

  test("keeps the side, and leads to all of its games in Top games", async () => {
    const html = await htmlOf("/feel/farming?side=critics");
    expect(html).toMatch(/href="\/feel\/words\/[a-z-]+\?side=critics"/);
    expect((await headOf("/feel/farming?side=critics")).canonical).toBe(`${HOME}/feel/farming`);
    expect(html).toContain('href="/top-games?words=farming&amp;side=critics"');
    const page = await request("/feel/farming?page=2");
    expect([page.status, page.headers.get("location")]).toEqual([301, "/top-games?words=farming"]);
    // It has a page of its own already, and search engines need only one.
    expect((await headOf("/top-games?words=farming")).canonical).toBe(`${HOME}/feel/farming`);
  });
});

describe("only some of the games", () => {
  test("make a planet of their own, whose numbers and walls have no others", async () => {
    const { map } = (await (await request("/planet/words/now")).json()) as { map: string };
    const left = await request(`/planet/words/only?map=${map}&from=2015`);
    expect(left.status).toBe(200);
    const [some, all] = [readWordFile(await left.arrayBuffer()), readWordFile(await (await request(fileOf(await htmlOf("/"))!)).arrayBuffer())];
    expect(some.counts).toHaveLength(all.counts.length);
    expect(some.counts.every((count, word) => count <= all.counts[word]!)).toBe(true);
    expect(some.counts.some((count, word) => count < all.counts[word]!)).toBe(true);
    const wall = (await (await request("/planet/words/wall/make.farming?from=2015")).json()) as { releaseYear: number | null }[];
    expect(wall.length).toBeGreaterThan(0);
    expect(wall.filter(({ releaseYear }) => releaseYear === null || releaseYear < 2015)).toEqual([]);
    expect((await request("/planet/words/only?from=2015&map=map-0123456789abcdef.bin")).status).toBe(409);
    expect((await request("/planet/words/only?from=2015")).status).toBe(409);
  });

  test("are those that a sentence finds, with as many as the line says", async () => {
    const { map } = (await (await request("/planet/words/now")).json()) as { map: string };
    const farming = wordAt("make.farming")!.at;
    const leaves = async (sentence: string) => {
      const [file, wall, html] = await Promise.all([request(`/planet/words/only?map=${map}&${sentence}`), request(`/planet/words/wall/make.farming?${sentence}`), htmlOf(`/feel?${sentence}`)]);
      const line = /class="line-count"><b[^>]*>([\d,]+)/.exec(html)![1];
      return { counts: readWordFile(await file.arrayBuffer()).counts[farming]!, wall: ((await wall.json()) as unknown[]).length, line: Number(line) };
    };
    // Every game of a word that was chosen has it, so its own wall holds all that are left.
    for (const sentence of ["more=make.farming", "more=make.farming&more=feel.triumph"]) {
      const { counts, wall, line } = await leaves(sentence);
      expect(wall, sentence).toBeGreaterThan(0);
      expect([counts, line], sentence).toEqual([wall, wall]);
    }
    const { counts, wall, line } = await leaves("lots=feel.calm&never=make.farming");
    expect([counts, wall]).toEqual([0, 0]);
    expect(line).toBeGreaterThan(0);
  });
  test("hold with somebody's own taste the games that suit them, as many as the line says, with their walls", async () => {
    const judged = (await sql<{ id: number }[]>`select game_id as id from catalog where game_id < ${COPY} and game_id in (select game_id from fingerprints) order by popularity desc, game_id`).map(({ id }) => id);
    const formOf = (loved: number[], no: number[] = []): TasteForm => ({ ...EMPTY_FORM, games: [...loved.map((id) => ({ id, verdict: "loved" as const, at: 1 })), ...no.map((id) => ({ id, verdict: "no" as const, at: 1 }))] });
    const own = formOf(judged.slice(0, 5), judged.slice(5, 7));
    const answerTo = async <T>(what: string, body: unknown) => (await (await request(`/taste/${what}`, { method: "POST", headers: { "content-type": "application/json", [NETWORK_HEADER]: "203.0.113.7" }, body: JSON.stringify(body) })).json()) as T;
    const search = "?more=feel.calm&me=1";
    const { map } = (await (await request("/planet/words/now")).json()) as { map: string };
    const [page, open, left, none] = await Promise.all([
      answerTo<{ left: { count: number } }>("feel", { form: own, search }),
      answerTo<{ left: { count: number } }>("feel", { form: own, search, open: ["farming"] }),
      answerTo<{ file: string; games: number[] }>("planet", { form: own, search, map }),
      answerTo<null>("planet", { form: formOf(judged.slice(0, 2)), search, map }),
    ]);
    expect(none, "Too little is known about them").toBeNull();
    expect(left.games.filter((id) => judged.slice(0, 7).includes(id)), "None that they have played").toEqual([]);
    expect(left.games.length).toBeGreaterThan(5);
    expect(page.left.count).toBe(left.games.length);
    const { counts } = readWordFile(Uint8Array.from(Buffer.from(left.file, "base64")).buffer);
    const ownWall = async (word: string) => (await answerTo<{ id: number }[]>("wall", { form: EMPTY_FORM, words: [word], games: left.games, map })).map(({ id }) => id);
    const [calm, farming] = await Promise.all(["feel.calm", "make.farming"].map(ownWall));
    expect(calm!.toSorted()).toEqual(left.games.toSorted());
    expect([farming!.length, open.left.count]).toEqual([counts[wordAt("make.farming")!.at], farming!.length]);
    expect(await answerTo("planet", { form: own, search, map: "map-0123456789abcdef.bin" })).toBe("other map");
  });
  test("say whose taste they are for to nobody: the address with it gives what everybody gets", async () => {
    const { map } = (await (await request("/planet/words/now")).json()) as { map: string };
    const [own, all] = await Promise.all(["&me=1", ""].map(async (me) => (await request(`/planet/words/only?map=${map}&more=feel.calm${me}`)).arrayBuffer()));
    expect(new Uint8Array(own!)).toEqual(new Uint8Array(all!));
  });

  test("say for each word how many would be left, and with a word that is chosen as many as Top games finds", async () => {
    const countsOf = async (search: string) => (await (await request(`/top-games/words?${search}`)).json()) as number[];
    const at = (slug: string) => ROUND_OF_WORDS.findIndex((word) => word.slug === slug);
    const [all, farming] = await Promise.all([countsOf(""), countsOf("words=farming")]);
    expect(all).toHaveLength(ROUND_OF_WORDS.length);
    expect(farming.every((count, word) => count <= all[word]!)).toBe(true);
    // Another word of the same kind leaves as many as both together find.
    expect(await htmlOf("/top-games?words=farming+calm&sort=popular")).toContain(`<output>${farming[at("calm")]} games</output>`);
  });
});

describe("the line and the wall", () => {
  /** Every word with few games, and some that have more. */
  const words = async () => {
    const counts = (await (await request("/top-games/words")).json()) as number[];
    return ROUND_OF_WORDS.filter(({ at }) => counts[at]! > 0 && counts[at]! <= LIST).toSorted((a, b) => counts[a.at]! - counts[b.at]!);
  };

  test("name as many games as each other, for one word, for several, and with a filter", async () => {
    const all = await words();
    const some = all.filter((_, at) => at < 6 || at % Math.ceil(all.length / 10) === 0);
    const asked = [...some.map((word) => [word]), ...some.slice(1).map((word, at) => [some[at]!, word]), [some[0]!, some.at(-1)!, some.at(-2)!]];
    const off: string[] = [];
    let few = 0;
    for (const own of asked) for (const filter of ["", "from=2015", "play=two-couch", "more=feel.calm", "lots=feel.tension&less=feel.calm&from=2015"]) {
      const line = await lineOf(`/feel/${own.map(({ slug }) => slug).join("/")}?${filter}`);
      const wall = await wallOf(`${own.map(({ address }) => address).join()}?${filter}`);
      if (own.length > 1 && line > 0 && line < 30) few += 1;
      if (line !== wall.length) off.push(`${own.map(({ slug }) => slug).join(" + ")} ${filter}: ${line} in the line, ${wall.length} on the wall`);
    }
    expect(off).toEqual([]);
    expect(few, "Some have few in common").toBeGreaterThan(0);
  });
});

describe("words together", () => {
  test("show what they have in common, whichever comes first, and stay out of search engines", async () => {
    const [one, other] = await Promise.all([headOf("/feel/farming/calm"), headOf("/feel/calm/farming")]);
    expect(one).toMatchObject({ canonical: null, robots: "noindex" });
    expect(one.heading).toMatch(/farming/i);
    expect(gamesIn(one.html).length).toBeGreaterThan(0);
    expect(gamesIn(one.html)).toEqual(gamesIn(other.html));
    expect((await wallOf("make.farming,feel.calm")).map(({ id }) => id).slice(0, 3)).toEqual(gamesIn(one.html).slice(0, 3));
  });

  test("can be three, and not more", async () => {
    expect((await request("/feel/farming/calm/cooking")).status).toBe(200);
    expect((await request("/feel/farming/calm/cooking/fear")).status).toBe(404);
    expect((await request("/planet/words/wall/make.farming,feel.calm,make.cooking,feel.fear")).status).toBe(404);
  });
});

test.each(["/feel/no-such-word", "/feel/farming/no-such-word", "/feel/farming/farming", "/feel/words", "/feel/words/no-such-group", "/feel/words/feelings/calm", "/planet/words/wall/no.such", "/planet/words/no-such-thing/make.farming"])("%s leads nowhere", async (path) => {
  expect((await request(path)).status).toBe(404);
});

test("a group has a page with all of its words, each as a link", async () => {
  const page = await headOf("/feel/words/feelings");
  expect(page).toMatchObject({ title: "Feelings: games by feel - GoodPlay", canonical: `${HOME}/feel/words/feelings`, robots: null });
  const { from, to } = LANDS.find(({ name }) => name === "Feelings")!;
  for (const { slug } of ROUND_OF_WORDS.slice(from, to)) expect(page.html).toContain(`href="/feel/${slug}"`);
});

test("a group that is called otherwise now leads there for good, with whatever is in the line", async () => {
  for (const [old, now] of [["/feel/words/know-how", "/feel/words/thinking"], ["/feel/words/places?platform=6", "/feel/words/in-town?platform=6"]]) {
    const answer = await request(old!);
    expect([answer.status, answer.headers.get("location")]).toEqual([301, now]);
  }
  expect((await request("/feel/words/know-how/calm")).status).toBe(404);
});

test("all groups are links at the end of the page, so nobody needs the planet to find a word", async () => {
  for (const path of ["/", "/feel/farming", "/feel/words/feelings"]) {
    const html = await htmlOf(path);
    const links = new Set([...html.matchAll(/href="(\/feel\/words\/[^"?]+)/g)].map(([, link]) => link));
    expect(links.size, path).toBe(LANDS.length);
  }
});

test("the sitemap names the groups and every word with a full page, and no two together", async () => {
  vi.stubEnv("GOODPLAY_URL", HOME);
  const paths = [...(await (await request("/sitemaps/pages-1.xml")).text()).matchAll(/<loc>https:\/\/goodplay\.example(\/feel\/[^<]*)<\/loc>/g)].map(([, path]) => path!);
  expect(paths.filter((path) => path.startsWith("/feel/words/"))).toHaveLength(LANDS.length);
  const words = paths.filter((path) => !path.startsWith("/feel/words/"));
  expect(words.length).toBeGreaterThan(0);
  expect(words.filter((path) => path.split("/").length !== 3)).toEqual([]);
});

// Behind all that compare two pages, because what calculates the lists remembers for a minute which games there are, each for itself. After this one two of them can differ.
describe("the line and the wall, once more", () => {
  test("have no game that a list hides", async () => {
    const [game] = await wallOf("make.farming");
    const before = await lineOf("/feel/farming");
    await sql`update catalog set erotic = true where game_id = ${game!.id}`;
    try {
      const own = new WordPlanet({ sql, folder, words: ROUND_OF_WORDS.map(({ address, text }) => ({ address, text })), planet: { shown: { file: "none", index: new Map() }, read: async () => null } as unknown as Sheets, order: async () => null });
      await own.make();
      const wall = (await own.wall(["make.farming"]))!.map(({ id }) => id);
      expect(wall).not.toContain(game!.id);
      expect(wall).toHaveLength(before - 1);
      expect(await lineOf("/feel/farming")).toBe(before - 1);
      expect(own.counts![ROUND_OF_WORDS.findIndex(({ address }) => address === "make.farming")]).toBe(before - 1);
    } finally {
      await sql`update catalog set erotic = false where game_id = ${game!.id}`;
    }
  });
});

describe("the server keeps the order of the games", () => {
  const words = ROUND_OF_WORDS.map(({ address, text }) => ({ address, text }));
  const planet = { shown: null, read: async () => null } as unknown as Sheets;
  const own = () => mkdtempSync(join(folder, "own-"));
  // It takes seconds and comes to the same each time, because nothing here changes what is known of a game.
  let workedOut: Promise<Order | null> | undefined;
  const worksOut = (asked: typeof words) => (workedOut ??= workOutOrder(sql, asked));

  test("and works it out once, also when it starts again, until a fingerprint changes", async () => {
    const at = own();
    let times = 0;
    const order = (asked: typeof words) => ((times += 1), worksOut(asked));
    const first = new WordPlanet({ sql, folder: at, words, planet, order });
    expect(first.counts).toBeNull();
    expect(first.hasTried, "A new version keeps its visitors waiting").toBe(false);
    await Promise.all([first.make(), first.make()]);
    expect(first.hasTried).toBe(true);
    const again = new WordPlanet({ sql, folder: at, words, planet, order });
    await again.make();
    expect(times).toBe(1);
    expect(again.counts).toEqual(first.counts);
    const before = readdirSync(join(at, "words")).toSorted();
    await sql`update fingerprints set calculated_at = now() where game_id = (select min(game_id) from fingerprints)`;
    await again.make();
    expect(times).toBe(2);
    // Another version of the site may still read the one before.
    const after = readdirSync(join(at, "words"));
    expect(after).toHaveLength(4);
    expect(after).toEqual(expect.arrayContaining(before));
    for (const seconds of [2, 3]) {
      await sql`update fingerprints set calculated_at = now() + ${`${seconds} seconds`}::interval where game_id = (select min(game_id) from fingerprints)`;
      await again.make();
    }
    expect(times).toBe(4);
    const last = readdirSync(join(at, "words"));
    expect(last).toHaveLength(6);
    expect(last.filter((file) => before.includes(file))).toEqual([]);
  });

  test("and makes it anew when a part of it is gone, and says until then that it doesn't know", async () => {
    const at = own();
    const shown = { shown: { file: "none", index: new Map() }, read: async () => null } as unknown as Sheets;
    let times = 0;
    const open = () => new WordPlanet({ sql, folder: at, words, planet: shown, order: (asked) => ((times += 1), worksOut(asked)) });
    const about = () => join(at, "words", readdirSync(join(at, "words")).find((file) => file.startsWith("about-"))!);
    const kept = open();
    await kept.make();
    const pair = [words[0]!.address, words[1]!.address];
    const games = await kept.wall(pair);
    expect(games).not.toBeNull();
    rmSync(about());
    expect(await kept.wall(pair)).toBeNull();
    expect(await kept.wall([pair[0]!])).not.toBeNull();
    await vi.waitFor(async () => expect(await kept.wall(pair)).toEqual(games), { timeout: 20_000 });
    expect(times).toBe(2);
    // Half of it, as after a full disk, and a server that begins with it.
    truncateSync(about(), 10);
    const next = open();
    await next.make();
    expect(times).toBe(3);
    expect(await next.wall(pair)).toEqual(games);
  });

  test("and goes on with the one before when it can't", async () => {
    const at = own();
    let isBroken = false;
    const order = async (asked: typeof words) => {
      if (isBroken) throw new Error("No room");
      return worksOut(asked);
    };
    const kept = new WordPlanet({ sql, folder: at, words, planet, order });
    await kept.make();
    const { counts } = kept;
    isBroken = true;
    // Then nobody waits for one that doesn't come.
    const none = new WordPlanet({ sql, folder: own(), words, planet, order });
    await none.make();
    expect([none.counts, none.hasTried]).toEqual([null, true]);
    await sql`update fingerprints set calculated_at = now() + interval '1 second' where game_id = (select min(game_id) from fingerprints)`;
    await kept.make();
    expect(kept.counts).toEqual(counts);
  });
});
