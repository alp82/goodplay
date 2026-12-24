import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { readMapFile } from "../core/planet/address.ts";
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
  expect(page).toContain("<h1>All games</h1>");
  expect(page.match(/class="brick/g)!.length).toBeGreaterThan(20);
  const response = await request(mapOf(page)!);
  expect(response.headers.get("cache-control")).toContain("immutable");
  const { head, games } = readMapFile(await response.arrayBuffer());
  expect([...games.ids]).toContain(placed);
  expect([...games.ids]).not.toContain(without);
  expect(head.regions.length).toBeGreaterThan(0);
});

test("a game without a place is found by its name and by a filter, and its page opens", async () => {
  const [{ name }] = await sql<[{ name: string }]>`select name from games where id = ${without}`;
  const [{ genre }] = await sql<[{ genre: string }]>`select terms.slug as genre from terms join games on terms.id = genre_ids[1] and kind = 'genre' where games.id = ${without}`;
  expect(gamesIn(await html(`/games?q=${encodeURIComponent(name)}`))[0]).toBe(without);
  const pages = await Promise.all([1, 2, 3, 4, 5, 6].map(async (page) => (await request(`/games?genre=${genre}&page=${page}`)).text()));
  expect(pages.flatMap(gamesIn)).toContain(without);
  const page = await html(await pathOf(without));
  expect(page).toContain(`<h1`);
  expect(page).not.toContain('class="piece"');
});

test("a game with a place shows the way to it, from a search engine too, and that address knows the game", async () => {
  const page = await html(await pathOf(placed));
  expect(page).toContain(`href="/games?at=${placed}"`);
  const there = await html(`/games?at=${placed}`);
  expect(there).toContain("<h1>All games</h1>");
  // Whoever is flown there needs its place and its cover at once.
  expect(there).toContain(`<img class="planet-ghost"`);
  expect(there).not.toContain(`<link rel="canonical" href="/games?at`);
});

test.each(["/games?q=skerry", "/games?sort=best&side=critics", "/games?sort=name&page=2", "/games?from=2015&to=2020", "/games?play=two-on-one-screen", "/games?genre=puzzle", "/games?at=nobody", "/games?at=999999999", "/games?q=nothing-like-this"])(
  "%s answers as it did before there was a planet",
  async (path) => {
    expect(await html(path)).toMatch(/<h1[ >]/);
  },
);

describe("what the browser asks for", () => {
  test("the neighbours of a game, and fewer on a phone", async () => {
    const [wide, narrow] = await Promise.all([json<Around>(`/planet/around/${placed}`), json<Around>(`/planet/around/${placed}?phone`)]);
    expect(wide.covers.length).toBeGreaterThan(narrow.covers.length);
    expect(await json(`/planet/around/${without}`)).toBeNull();
    expect(await json("/planet/around/nobody")).toBeNull();
  });

  test("names and scores of the games on a sheet, and nothing for one that isn't there", async () => {
    const cards = await json<{ id: number; name: string }[]>("/planet/games/0");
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
