import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { readFeel } from "../core/feel/memory.ts";
import { cellsOfLarge, gridOf } from "../core/planet/grid.ts";
import { directionsOf } from "../core/planet/map.ts";
import { type Candidate, changeMap, makeMap } from "../core/planet/places.ts";
import { type PlanetMap, readMap, rebuildPlanet, restorePlanet, writePlanet } from "../core/planet/index.ts";
import { madeUpDatabase } from "./support/database.ts";
import { COPY, madeUpPlanet } from "./support/planet.ts";

const sql = await madeUpDatabase();
const folder = mkdtempSync(join(tmpdir(), "goodplay-planet-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const now = new Date();
type Shape = Pick<PlanetMap, "rings" | "places">;
const planet = async () => (await readMap(sql))!;
/** These lose their place, as if nobody had known them yet. */
const forget = (part: number) => sql`delete from planet_places using games where games.id = game_id and igdb_id / ${COPY} >= ${part}`;

beforeAll(() => madeUpPlanet(sql), 60_000);

/** Every cell that a cover hangs on. */
const cellsOn = ({ rings, places }: Shape) => places.flatMap(({ cell, isLarge }) => (isLarge ? cellsOfLarge(gridOf(rings), cell) : [cell]));
const nothingOverlaps = (map: Shape) => {
  const cells = cellsOn(map);
  expect(new Set(cells).size, "No two covers hang on the same cell").toBe(cells.length);
  expect(Math.max(...cells)).toBeLessThan(gridOf(map.rings).cells);
};
/** Where each game hangs, by its number. */
const spots = ({ rings, places }: Shape) => {
  const at = directionsOf(gridOf(rings), places);
  return new Map(places.map(({ gameId }, index) => [gameId, at.subarray(index * 3, index * 3 + 3)]));
};
const apart = (a: Float64Array, b: Float64Array) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
/** How alike each of these games and its nearest neighbours are, from 0 for anybody to 1 for the most alike. */
async function likenessNearby(map: Shape, games: number[]): Promise<number> {
  const feel = (await readFeel(sql))!;
  const at = spots(map);
  const shares = games.map((game) => {
    const likes = feel.likeness.withAll(feel.prints.row.get(game)!);
    const others = [...at.keys()].filter((id) => id !== game);
    const near = others.toSorted((a, b) => apart(at.get(game)!, at.get(a)!) - apart(at.get(game)!, at.get(b)!)).slice(0, 5);
    const like = (id: number) => likes[feel.prints.row.get(id)!]!;
    return near.reduce((sum, id) => sum + others.filter((other) => like(other) < like(id)).length / others.length, 0) / near.length;
  });
  return shares.reduce((sum, share) => sum + share, 0) / shares.length;
}

test("every game with a cover and a fingerprint has a place of its own, and games that feel alike are neighbours", async () => {
  const map = await planet();
  const waiting = await sql<{ id: number }[]>`select distinct game_id as id from catalog join fingerprints using (game_id) where cover_image_id is not null and not erotic`;
  expect(map.places.map(({ gameId }) => gameId).toSorted((a, b) => a - b)).toEqual(waiting.map(({ id }) => id).toSorted((a, b) => a - b));
  nothingOverlaps(map);
  expect(map.places.some(({ isLarge }) => isLarge)).toBe(true);
  expect(await likenessNearby(map, map.places.map(({ gameId }) => gameId))).toBeGreaterThan(0.75);
});

test("nothing is written while nobody waits for a place", async () => {
  const before = await planet();
  await rebuildPlanet(sql, { now: new Date(Date.now() + 60_000) });
  expect((await planet()).changedAt).toEqual(before.changedAt);
});

test("a game keeps its place when others come, and new ones hang near their like", async () => {
  await forget(6);
  const before = await planet();
  await rebuildPlanet(sql, { now });
  const after = await planet();
  const [old, next] = [spots(before), spots(after)];
  expect(after.rings).toBe(before.rings);
  nothingOverlaps(after);
  const height = gridOf(after.rings).height;
  // A large cover that makes room stays on one of its own four cells.
  for (const [game, at] of old) expect(apart(at, next.get(game)!) / height, `Game ${game}`).toBeLessThan(0.8);
  const small = before.places.filter(({ isLarge }) => !isLarge).map(({ gameId }) => gameId);
  expect(small.every((game) => apart(old.get(game)!, next.get(game)!) === 0)).toBe(true);
  const added = after.places.map(({ gameId }) => gameId).filter((game) => !old.has(game));
  expect(added.length).toBeGreaterThan(30);
  expect(await likenessNearby(after, added)).toBeGreaterThan(0.7);
});

test("the planet grows for many new games, and everybody stays where people know them", async () => {
  const feel = (await readFeel(sql))!;
  const all = await sql<(Candidate & { copy: number })[]>`
    select game_id as "gameId", case when combined is not null then score_rank end::float8 as standing, catalog.popularity, igdb_id / ${COPY} as copy
    from catalog join games on games.id = game_id where game_id = any(${(await planet()).places.map(({ gameId }) => gameId)}::int[]) order by game_id`;
  const [first, added] = [all.filter(({ copy }) => copy < 3), all.filter(({ copy }) => copy >= 3)];
  const before = await makeMap(feel, first);
  const after = await changeMap(feel, before, { gone: new Set(), added, standings: new Map(all.map((game) => [game.gameId, game])) });
  expect(after.rings).toBeGreaterThan(before.rings);
  expect(after.places).toHaveLength(all.length);
  nothingOverlaps(after);
  const [old, next] = [spots(before), spots(after)];
  const moved = [...old].map(([game, at]) => apart(at, next.get(game)!) / gridOf(before.rings).height).toSorted((a, b) => a - b);
  // On so small a planet each new ring moves everybody. On the real one half of them move by one cover.
  expect(moved[moved.length >> 1]!).toBeLessThan(1.5);
});

test("a game that is gone leaves its cell free, and nobody else moves", async () => {
  await sql`truncate planet, planet_regions, planet_places`;
  await rebuildPlanet(sql, { now });
  const before = await planet();
  const gone = before.places.find(({ isLarge }) => !isLarge)!;
  await sql`delete from catalog where game_id = ${gone.gameId}`;
  await rebuildPlanet(sql, { now });
  const after = await planet();
  expect(after.places).toEqual(before.places.filter(({ gameId }) => gameId !== gone.gameId));
});

test("a backup brings the same planet back, and never overwrites one", async () => {
  const before = await planet();
  const path = join(folder, "planet.jsonl.gz");
  expect(await writePlanet(sql, path, now)).toEqual({ place: before.places.length });
  expect(await restorePlanet(sql, path, now)).toEqual({ added: 0, alreadyThere: before.places.length, missing: 0 });
  await sql`truncate planet, planet_regions, planet_places`;
  expect(await restorePlanet(sql, path, now)).toEqual({ added: before.places.length, alreadyThere: 0, missing: 0 });
  const { changedAt: _, ...same } = before;
  expect(await planet()).toMatchObject(same);
});
