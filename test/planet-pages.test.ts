import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { COVERS_AT_ONCE, readCovers, readMapFile } from "../core/planet/address.ts";
import type { Beside } from "../core/planet/around.ts";
import type { Around } from "../core/planet/sheets.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";
import { COPY, madeUpPlanet } from "./support/planet.ts";

const sql = await madeUpDatabase();
const folder = mkdtempSync(join(tmpdir(), "goodplay-planet-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

let request: Awaited<ReturnType<typeof openSite>>;
let [placed, without] = [0, 0];
const html = async (path: string) => {
  const response = await request(path);
  if (response.status !== 200) throw new Error(`${path} answers with ${response.status}`);
  return (await response.text()).replaceAll("<!-- -->", "");
};
const json = async <Answer>(path: string) => (await (await request(path)).json()) as Answer;
const gamesIn = (page: string) => [...page.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id));
const mapOf = (page: string) => /<link rel="preload" href="(\/planet\/map-[^"]+)"/.exec(page)?.[1];

beforeAll(async () => {
  await madeUpPlanet(sql);
  // Nobody has ever said how this one feels, as with most games there are.
  [{ id: without }] = await sql<[{ id: number }]>`select id from games where igdb_id = ${7 * COPY + 1}`;
  await sql`delete from fingerprints where game_id = ${without}`;
  await sql`delete from planet_places where game_id = ${without}`;
  [{ id: placed }] = await sql<[{ id: number }]>`select game_id as id from planet_places join games on games.id = game_id where igdb_id = 1`;
  process.env.GOODPLAY_PLANET = folder;
  request = await openSite(sql);
  // The site makes its first sheets when it starts, and answers meanwhile. A game's page waits for them.
  const path = await pathOf(placed);
  await vi.waitUntil(async () => (await html(path)).includes('class="piece"'), { timeout: 30_000, interval: 500 });
}, 90_000);

test("All games comes as a list from the server, with the planet in front of it", async () => {
  const page = await html("/games");
  expect(page).toMatch(/<h1[^>]*>All games<\/h1>/);
  expect(page.match(/class="brick/g)!.length).toBeGreaterThan(20);
  const response = await request(mapOf(page)!);
  expect(response.headers.get("cache-control")).toContain("immutable");
  const { head, games } = readMapFile(await response.arrayBuffer());
  expect([...games.ids]).toContain(placed);
  expect([...games.ids]).not.toContain(without);
  expect(head.regions.length).toBeGreaterThan(0);
});

test("a tab that stayed open hears of the newest map, also when nobody looks for anything", async () => {
  const file = mapOf(await html("/games"));
  const all = await json<Record<string, unknown>>("/games/found");
  expect(all).toEqual({ file, start: { lat: expect.any(Number) as number, lon: expect.any(Number) as number }, found: null, first: [] });
  expect(await json("/games/found?sort=name")).toEqual(all);
  expect(await json("/games/found?q=skerry")).toMatchObject({ file, start: all.start, found: expect.any(String) as string });
});

test("a game without a place is found by its name and by a filter, and its page opens", async () => {
  const [{ name }] = await sql<[{ name: string }]>`select name from games where id = ${without}`;
  const [{ genre }] = await sql<[{ genre: string }]>`select terms.slug as genre from terms join games on terms.id = genre_ids[1] and kind = 'genre' where games.id = ${without}`;
  expect(gamesIn(await html(`/games?q=${encodeURIComponent(name)}`))[0]).toBe(without);
  const pages = await Promise.all([1, 2, 3, 4, 5, 6].map(async (page) => (await request(`/top-games?genre=${genre}&sort=popular&page=${page}`)).text()));
  expect(pages.flatMap(gamesIn)).toContain(without);
  const page = await html(await pathOf(without));
  expect(page).toContain(`<h1`);
  expect(page).not.toContain('class="piece"');
});

test("a game with a place shows the way to it, from a search engine too, and that address knows the game", async () => {
  const page = await html(await pathOf(placed));
  expect(page).toContain(`href="/games?at=${placed}"`);
  const there = await html(`/games?at=${placed}`);
  expect(there).toMatch(/<h1[^>]*>All games<\/h1>/);
  // Whoever is flown there needs its place and its cover at once.
  expect(there).toContain(`<img class="planet-ghost"`);
  expect(there).not.toContain(`<link rel="canonical" href="/games?at`);
});

test("a game's page learns which covers hang beside it on the planet, and nothing about one without a place", async () => {
  const beside = await json<Beside[]>(`/planet/beside/${placed}`);
  expect(beside.length).toBeGreaterThan(3);
  expect(beside.length).toBeLessThanOrEqual(16);
  const [{ image }] = await sql<[{ image: string }]>`select cover_image_id as image from games where id = ${placed}`;
  expect(beside.map((one) => one.image)).not.toContain(image);
  // Measured in widths of its own cover: beside it, and none on it.
  for (const { x, y, w } of beside) {
    expect(w).toBeGreaterThan(0.3);
    expect(Math.max(Math.abs(x), Math.abs(y))).toBeGreaterThan(0.4);
    expect(Math.abs(x)).toBeLessThanOrEqual(7);
  }
  for (const other of [without, "nobody"]) expect(await json(`/planet/beside/${other}`)).toEqual([]);
});

test.each(["/games?q=skerry", "/games?from=2015&to=2020", "/games?play=two-on-one-screen", "/games?genre=puzzle", "/games?at=nobody", "/games?at=999999999", "/games?q=nothing-like-this"])(
  "%s answers with a planet",
  async (path) => {
    expect(await html(path)).toMatch(/<h1[ >]/);
  },
);

describe("what somebody looks for", () => {
  /** The games that the planet shows, by the bits that a page has for it. */
  const shownBy = (bits: string, ids: Uint32Array) => {
    const bytes = Buffer.from(bits, "base64");
    return [...ids].filter((_, index) => bytes[index >> 3]! & (1 << (index & 7)));
  };

  test.each(["q=skerry+light", "q=horror", "genre=puzzle", "platform=switch", "q=horror&platform=switch&from=2015&to=2021", "q=horror+on+the+switch", "q=games+like+ashfall+keep", "q=horror+ps5&genre=puzzle"])(
    "%s is the same in the list and on the planet",
    async (search) => {
      const first = await html(`/games?${search}`);
      const pages = Number(/of (\d+)/.exec(/<nav[^>]*class="pages"[^>]*>.*?<\/nav>/s.exec(first)?.[0] ?? "")?.[1] ?? 1);
      // The first page is on the ground below the planet, and "Top games" has the others.
      const next = async (page: number) => html((await request(`/games?${search}&page=${page}`)).headers.get("location")!);
      const all = [first, ...(await Promise.all(Array.from({ length: pages - 1 }, (_, page) => next(page + 2))))].flatMap(gamesIn);
      const { games } = readMapFile(await (await request(mapOf(first)!)).arrayBuffer());
      const { found, first: best } = await json<{ found: string; first: number[] }>(`/games/found?${search}`);
      const onIt = new Set(games.ids);
      expect(all.length).toBeGreaterThan(0);
      expect(shownBy(found, games.ids).toSorted((a, b) => a - b)).toEqual([...new Set(all)].filter((id) => onIt.has(id)).toSorted((a, b) => a - b));
      // The best on the first page, whose biggest cover may stand in front.
      const ahead = gamesIn(first).filter((id) => onIt.has(id));
      expect(best.slice(0, ahead.length).map((index) => games.ids[index]!).toSorted((a, b) => a - b)).toEqual(ahead.toSorted((a, b) => a - b));
    },
  );

  test("words that complete others are the same for everybody, so nobody says what they type", async () => {
    const answer = await request("/games/words");
    expect(answer.headers.get("cache-control")).toContain("public");
    expect((await answer.json() as { known: string }).known.split("\n")).toEqual(expect.arrayContaining(["horror", "skerry light"]));
  });
});

describe("what the browser asks for", () => {
  test("single covers, all in one answer", async () => {
    const map = mapOf(await html("/games"))!.replace("/planet/", "");
    const ask = (body: unknown, method = "POST") => request("/planet/covers", { method, ...(method === "POST" && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }) });
    expect(readCovers(await (await ask({ map, tier: 1, who: [0, 5, 3] })).arrayBuffer())).toHaveLength(3);
    const full = await ask({ map, tier: 1, who: Array.from({ length: COVERS_AT_ONCE }, () => 0) });
    expect(readCovers(await full.arrayBuffer())).toHaveLength(COVERS_AT_ONCE);
    expect((await ask({ map, tier: 1, who: Array.from({ length: 5_000 }, () => 0) })).status).toBe(400);
    expect((await request("/planet/covers")).status).toBe(405);
    for (const wrong of [{}, { map, tier: 1 }, { map, tier: 1, who: ["0"] }, { map, tier: 7, who: [0] }, { map: "map-gone.bin", tier: 1, who: [0] }, null]) {
      expect((await ask(wrong)).status, JSON.stringify(wrong)).toBeGreaterThanOrEqual(400);
      expect((await ask(wrong)).status, JSON.stringify(wrong)).toBeLessThan(500);
    }
  });

  test("the neighbours of a game, and fewer on a phone", async () => {
    const [wide, narrow] = await Promise.all([json<Around>(`/planet/around/${placed}`), json<Around>(`/planet/around/${placed}?phone`)]);
    expect(wide.covers.length).toBeGreaterThan(narrow.covers.length);
    expect(await json(`/planet/around/${without}`)).toBeNull();
    expect(await json("/planet/around/nobody")).toBeNull();
  });

  test("names and scores of the games on a sheet, and nothing for one that isn't there", async () => {
    const cards = await json<{ id: number; name: string }[]>("/planet/games/0");
    const file = mapOf(await html("/games"))!.split("/").at(-1)!;
    const latest = await json<typeof cards>(`/planet/games/0?map=${file}`);
    expect(new Set(latest)).toEqual(new Set(cards));
    expect((await request("/planet/games/0?map=retired.bin")).status).toBe(409);
    expect(cards.length).toBeGreaterThan(10);
    expect(JSON.stringify(cards)).not.toMatch(/"rank"/i);
    expect(await json("/planet/games/9999")).toEqual([]);
    expect(await json("/planet/games/nobody")).toEqual([]);
  });

  test("no file but those of the planet", async () => {
    for (const path of ["/planet/state.json", "/planet/..%2Fstate.json", "/planet/map-gone.bin", "/planet/%2e%2e%2f%2e%2e%2f.env"]) {
      expect((await request(path)).status, path).toBe(404);
    }
  });
});

const pathOf = async (id: number) => `/game/${id}-${(await sql<{ slug: string }[]>`select slug from games where id = ${id}`)[0]!.slug}`;
