import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { preset } from "../app/computer/parts.ts";
import { AGES } from "../core/catalog/query.ts";
import { EMPTY_FORM } from "../core/taste/verdicts.ts";
import { planetFile, readMapFile } from "../core/planet/address.ts";
import { NONE, readWordFile } from "../core/word-planet/address.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";
import { madeUpPlanet } from "./support/planet.ts";

// Wherever games hang, a filter for children shows only those that are known to be for them.

const sql = await madeUpDatabase();
const folder = mkdtempSync(join(tmpdir(), "goodplay-age-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
let get: Awaited<ReturnType<typeof openSite>>;
let map = "";
const ages = new Map<number, number | null>();
/** The games of the map, in its order. */
let places: Uint32Array;

beforeAll(async () => {
  await madeUpPlanet(sql);
  // The made-up shop and boards know a few. Here every sixth game has each age, and as many have none.
  await sql`update catalog set age = (array[0, 6, 12, 16, 18, null])[1 + game_id % 6] where not erotic`;
  for (const { id, age } of await sql<{ id: number; age: number | null }[]>`select game_id as id, age from catalog`) ages.set(id, age);
  process.env.GOODPLAY_PLANET = folder;
  get = await openSite(sql);
  const newest = await vi.waitUntil(async () => (await (await get("/planet/words/now")).json()) as { map: string } | null, { timeout: 60_000, interval: 500 });
  ({ map } = newest);
  places = readMapFile(await (await get(planetFile(map))).arrayBuffer()).games.ids;
}, 90_000);

const ask = (path: string, body?: unknown) => get(path, body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
async function json<T>(path: string, body?: unknown): Promise<T> {
  const answer = await ask(path, body);
  expect(answer.status, path).toBe(200);
  return (await answer.json()) as T;
}
const withPc = <T>(path: string) => json<T>(`/computer/${path}`, preset(1).computer);
type Games = { id: number }[];
const idsOf = (games: Games) => games.map(({ id }) => id);
/** The games that a page links to. Its header and footer link to none. */
const linked = async (path: string): Promise<number[]> => {
  const answer = await ask(path);
  expect(answer.status, path).toBe(200);
  return [...(await answer.text()).matchAll(/href="\/game\/(\d+)/g)].map(([, id]) => Number(id));
};
const placedIn = (found: string): number[] => {
  const bytes = Buffer.from(found, "base64");
  return [...places].filter((_, k) => (bytes[k >> 3]! >> (k & 7)) & 1);
};
const inTowers = (file: ArrayBuffer | Uint8Array): number[] => {
  const words = readWordFile(new Uint8Array(file).slice().buffer);
  return [...new Set([...words.best].filter((game) => game !== NONE).map((game) => places[words.places[game]!]!))];
};

/** Each place where games hang, by what it shows for an age. */
const PLACES: [name: string, shown: (age: number) => Promise<number[]>][] = [
  ["All games", (age) => linked(`/games?age=${age}`)],
  ["All games with a filter that finds nothing", (age) => linked(`/games?age=${age}&genre=puzzle&from=1951&to=1951`)],
  ["All games for a typed word", (age) => linked(`/games?age=${age}&q=horror`)],
  ["All games for what is like a game", (age) => linked(`/games?age=${age}&q=${encodeURIComponent("games like ashfall keep")}`)],
  ["the planet of all games", async (age) => placedIn((await json<{ found: string }>(`/games/found?age=${age}`)).found)],
  ["Top games, with the best of each year", (age) => linked(`/top-games?age=${age}`)],
  ["Top games with a word", (age) => linked(`/top-games?age=${age}&words=farming`)],
  ["By feel at its start", (age) => linked(`/?age=${age}`)],
  ["By feel for a sentence", (age) => linked(`/feel?more=feel.calm&age=${age}`)],
  ["By feel for a sentence that hardly fits", (age) => linked(`/feel?more=feel.fear&more=make.farming&platform=game-boy&from=1960&to=1961&age=${age}`)],
  ["the page of a word", (age) => linked(`/feel/farming?age=${age}`)],
  ["the towers", async (age) => inTowers(await (await ask(`/planet/words/only?age=${age}&map=${map}`)).arrayBuffer())],
  ["the towers for a sentence", async (age) => inTowers(await (await ask(`/planet/words/only?more=feel.calm&age=${age}&map=${map}`)).arrayBuffer())],
  ["the wall of a word", async (age) => idsOf(await json<Games>(`/planet/words/wall/make.farming?age=${age}`))],
  ["All games with a computer", async (age) => {
    const { result, planet } = await withPc<{ result: { games: Games }; planet: { found: string } }>(`games?age=${age}`);
    return [...idsOf(result.games), ...placedIn(planet.found)];
  }],
  ["Top games with a computer", async (age) => {
    const { games, around } = await withPc<{ games: Games; around: { years: Games } }>(`top-games?age=${age}&offset=0`);
    return [...idsOf(games), ...idsOf(around.years)];
  }],
  ["the towers with a computer", async (age) => inTowers(Buffer.from(await withPc<string>(`words?age=${age}&map=${map}`), "base64"))],
  ["a wall with a computer", async (age) => idsOf(await withPc<Games>(`wall?of=make.farming&age=${age}&map=${map}`))],
  ["the list of a word with a computer", async (age) => idsOf((await withPc<{ games: Games }>(`feel?of=farming&list=1&age=${age}`)).games)],
  ["the games for somebody", async (age) => {
    const loved = await sql<{ id: number }[]>`select game_id as id from fingerprints join catalog using (game_id) order by popularity desc, game_id limit 5`;
    const form = { ...EMPTY_FORM, games: loved.map(({ id }) => ({ id, verdict: "loved", at: 1 })) };
    return idsOf((await json<{ games: Games }>("/taste/games", { form, search: `?age=${age}` })).games);
  }],
];

describe.each(PLACES)("%s", (_, shown) => {
  test("shows only games that are known to be for that age", async () => {
    let seen = 0;
    for (const age of AGES) {
      const ids = await shown(age);
      seen += ids.length;
      expect(ids.filter((id) => !((ages.get(id) ?? Infinity) <= age)), `for ${age}`).toEqual([]);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

test("every count is that of the games that are for this age", async () => {
  for (const age of AGES) {
    const count = [...ages.values()].filter((from) => from !== null && from <= age).length;
    const onPc = await withPc<{ left: { count: number } }>(`games?age=${age}`);
    expect(onPc.left.count).toBeGreaterThan(0);
    expect(onPc.left.count).toBeLessThanOrEqual(count);
    expect((await withPc<{ left: { count: number } }>(`feel?age=${age}`)).left.count).toBe(onPc.left.count);
    for (const path of ["/games", "/"]) expect(await (await ask(`${path}?age=${age}`)).text(), `${path} for ${age}`).toContain(`<p class="line-count"><b>${count}</b>`);
  }
});

test("an older child finds what a younger one does, and whatever is no age for a child filters nothing", async () => {
  const [six, twelve] = [6, 12].map((age) => [...ages].filter(([, from]) => from !== null && from <= age).length);
  expect(six).toBeLessThan(twelve!);
  const all = await linked("/top-games");
  expect(all.some((id) => (ages.get(id) ?? 18) === 18)).toBe(true);
  for (const wrong of ["0", "18", "abc", "-6"]) expect(await linked(`/top-games?age=${wrong}`), wrong).toEqual(all);
});
