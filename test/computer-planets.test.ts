import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { preset } from "../app/computer/parts.ts";
import { ROUND_OF_WORDS, wordAt } from "../app/word-planet/words.ts";
import { record, save } from "../core/computer/answers.ts";
import { PC_PLATFORMS } from "../core/igdb/terms.ts";
import { IN_TOWER, NONE, readWordFile } from "../core/word-planet/address.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";
import { madeUpPlanet } from "./support/planet.ts";

// The planet of words and that of all games, for whoever has chosen a computer.

const sql = await madeUpDatabase();
const folder = mkdtempSync(join(tmpdir(), "goodplay-computer-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
let get: Awaited<ReturnType<typeof openSite>>;
let map = "";
/** For a computer, or known to be for others only. */
let onPc = new Set<number>();
let short = new Set<number>();

const [EASY, HARD] = ["0 W 1 1 2 1 1 4 N N N 720 30 1080 60", "0 W 4 4 64 4 4 128 N N N 720 30 1080 60"];
const TURN = { well: 0, enough: 1, short: 3 } as const;
interface Hung {
  id: number;
  name: string;
  place: number | null;
  hint?: keyof typeof TURN | null;
}

beforeAll(async () => {
  await madeUpPlanet(sql);
  const games = await sql<{ id: number; igdb: number; pc: boolean; needs: boolean }[]>`
    select c.game_id as id, g.igdb_id as igdb, c.platform_ids = '{}' or c.platform_ids && ${PC_PLATFORMS}::int[] as pc, 6 = any(c.platform_ids) as needs from catalog c join games g on g.id = c.game_id order by 1`;
  onPc = new Set(games.filter(({ pc }) => pc).map(({ id }) => id));
  const judged = games.filter(({ needs }) => needs);
  await save(sql, judged.flatMap(({ igdb }, k) => (k % 3 === 0 ? [record(igdb, HARD, "test")] : k % 3 === 1 ? [record(igdb, EASY, "test")] : [])));
  short = new Set(judged.filter((_, k) => k % 3 === 0).map(({ id }) => id));
  process.env.GOODPLAY_PLANET = folder;
  get = await openSite(sql);
  const newest = await vi.waitUntil(async () => (await (await get("/planet/words/now")).json()) as { map: string } | null, { timeout: 60_000, interval: 500 });
  ({ map } = newest);
}, 90_000);

const post = (path: string, body: unknown = preset(1).computer) => get(`/computer/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
async function asked<Answer>(path: string): Promise<Answer> {
  const answer = await post(path);
  expect(answer.status, path).toBe(200);
  expect(answer.headers.get("cache-control")).toBe("private, no-store");
  return (await answer.json()) as Answer;
}
const usualWall = async (path: string) => (await (await get(`/planet/words/wall/${path}`)).json()) as Hung[];
const turnOf = ({ hint }: Hung) => (hint ? TURN[hint] : 2);

describe("the planet of words", () => {
  test.each(["make.farming", "make.farming,feel.coziness", "feel.tension"])("has the same games as usual on the wall of %s, without those for no computer, and what runs well first", async (words) => {
    const [usual, own] = [await usualWall(words), await asked<Hung[]>(`wall?of=${words}&map=${map}`)];
    expect(own.length).toBeGreaterThan(3);
    expect(own.map(({ id }) => id).toSorted()).toEqual(usual.map(({ id }) => id).filter((id) => onPc.has(id)).toSorted());
    expect(own.map(turnOf)).toEqual(own.map(turnOf).toSorted());
    expect(own.filter(({ id }) => short.has(id)).every(({ hint }) => hint === "short")).toBe(true);
    // Each turn keeps the usual order. That of a wall of several words also keeps a series apart, so there it is only the first one.
    if (words.includes(",")) return;
    const place = new Map(usual.map(({ id }, at) => [id, at]));
    for (const turn of [0, 1, 2, 3]) {
      const places = own.filter((game) => turnOf(game) === turn).map(({ id }) => place.get(id)!);
      expect(places).toEqual(places.toSorted((a, b) => a - b));
    }
  });

  test("begins with the same games as the wall, and counts them", async () => {
    const file = readWordFile(Uint8Array.from(Buffer.from(await asked<string>(`words?&map=${map}`), "base64")).buffer);
    expect(file.counts).toHaveLength(ROUND_OF_WORDS.length);
    const { at } = wordAt("make.farming")!;
    const wall = await asked<Hung[]>(`wall?of=make.farming&map=${map}`);
    const { left } = await asked<{ left: { count: number } }>("feel?of=farming");
    expect([file.counts[at], left.count]).toEqual([wall.length, wall.length]);
    const tower = [...file.best.subarray(at * IN_TOWER, (at + 1) * IN_TOWER)].filter((game) => game !== NONE).map((game) => file.places[game]);
    expect(tower).toEqual(wall.map(({ place }) => place).filter((place) => place !== null).slice(0, IN_TOWER));
  });

  test("keeps to a platform that somebody asks for", async () => {
    const [platform] = await sql<{ slug: string; id: number }[]>`
      select t.slug, t.id from terms t join catalog c on t.id = any(c.platform_ids) where t.kind = 'platform' and not (c.platform_ids && ${PC_PLATFORMS}::int[]) group by 1, 2 order by count(*) desc limit 1`;
    const { left } = await asked<{ left: { count: number } }>(`feel?platform=${platform!.slug}`);
    const [all] = await sql<[{ count: number }]>`select count(*)::int as count from catalog where ${platform!.id} = any(platform_ids) and not erotic`;
    expect(left.count).toBe(all.count);
  });

  test("says when its games are numbered anew", async () => {
    expect(await asked("words?&map=map-0123456789abcdef.bin")).toBe("other map");
    expect(await asked("wall?of=make.farming&map=map-0123456789abcdef.bin")).toBe("other map");
  });

  test("as a list has the same games in the same order", async () => {
    const [list, wall] = [await asked<{ games: Hung[] }>("feel?of=farming&list=1"), await asked<Hung[]>(`wall?of=make.farming&map=${map}`)];
    expect(list.games.slice(0, 5).map(({ id }) => id)).toEqual(wall.slice(0, 5).map(({ id }) => id));
    expect(list.games.every(({ id }) => onPc.has(id))).toBe(true);
  });
});

interface Found {
  result: { games: { id: number }[]; total: number };
  left: { count: number };
  planet: { found: string; first: number[]; hasFront?: boolean };
}
const bits = (found: string) => [...Buffer.from(found, "base64")].reduce((sum, byte) => sum + byte.toString(2).replaceAll("0", "").length, 0);

describe("the planet of all games", () => {
  test("gathers the games for a computer, in the order of Top games", async () => {
    const { result, left, planet } = await asked<Found>("games");
    const top = await asked<{ games: { id: number }[]; around: { count: { count: number } } }>("top-games?offset=0");
    expect(result.games.every(({ id }) => onPc.has(id))).toBe(true);
    expect(left.count).toBe(top.around.count.count);
    const scored = top.games.map(({ id }) => id);
    expect(result.games.map(({ id }) => id).filter((id) => scored.includes(id)).slice(0, 5)).toEqual(scored.slice(0, 5));
    expect(planet.hasFront).toBe(true);
    expect(bits(planet.found)).toBeLessThanOrEqual(left.count);
  });

  test("together with another filter has what both leave, also while somebody points at it", async () => {
    const [all, one, tried] = [await asked<Found>("games"), await asked<Found>("games?genre=puzzle"), await asked<Found["planet"]>("found?genre=puzzle")];
    expect(one.left.count).toBeGreaterThan(0);
    expect(one.left.count).toBeLessThan(all.left.count);
    expect(tried).toEqual(one.planet);
  });
});

test.each(["games", "found", "words", "wall", "feel"])("%s answers only a question with a computer in its body", async (what) => {
  expect((await post(what, { graphics: "x" })).status).toBe(400);
  expect((await get(`/computer/${what}`)).status).toBe(405);
});
