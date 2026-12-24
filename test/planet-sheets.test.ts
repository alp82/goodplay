import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, expect, onTestFinished, test, vi } from "vitest";
import { readCovers, readMapFile } from "../core/planet/address.ts";
import type { Found } from "../core/pictures/index.ts";
import { gridOf, slotsOf, TIERS, tilesOf } from "../core/planet/grid.ts";
import { rebuildPlanet } from "../core/planet/index.ts";
import { Sheets } from "../core/planet/sheets.ts";
import { hashOf } from "../core/planet/work.ts";
import { madeUpDatabase } from "./support/database.ts";
import { COPY, madeUpPlanet } from "./support/planet.ts";
import { fastClock } from "./support/world.ts";

const sql = await madeUpDatabase();
const folder = mkdtempSync(join(tmpdir(), "goodplay-planet-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const files = () => readdirSync(join(folder, "files")).filter((name) => name.endsWith(".webp"));

let red: Buffer;
const isRed = (color: number[]) => [192, 16, 32].every((value, index) => Math.abs(color[index]! - value) < 12);
/** What IGDB has for a cover right now, and which ones it was asked for. */
const igdb = { asked: [] as string[], answer: (_: string): Found => ({ is: "there", bytes: red }) };
const open = (into = folder) => new Sheets({
  sql, folder: into, clock: fastClock, log: () => {},
  covers: { isHere: async () => true, get: async (id) => {
    igdb.asked.push(id);
    return igdb.answer(id);
  } },
});
let sheets = open();
const map = () => readMapFile(new Uint8Array(readFileSync(join(folder, "files", sheets.shown!.file))).buffer);

beforeAll(async () => {
  red = await sharp({ create: { width: 264, height: 352, channels: 3, background: "#c01020" } }).jpeg().toBuffer();
  await madeUpPlanet(sql);
}, 60_000);

test("while no cover comes there is a planet of plain colors, and nobody waits for the rest", async () => {
  igdb.answer = () => ({ is: "later" });
  await sheets.make();
  expect(sheets.shown?.index.size).toBeGreaterThan(200);
  const { head, games } = map();
  expect(head.games).toBe(sheets.shown?.index.size);
  expect(new Set(games.colors).size).toBeGreaterThan(5);
  // IGDB is away, so it isn't asked for every one of them.
  expect(igdb.asked.length).toBeLessThan(60);
});

test("sheets have each cover where the browser looks for it, and the map its color", async () => {
  igdb.answer = () => ({ is: "there", bytes: red });
  await sheets.make();
  const { head, games } = map();
  expect(head.sheets.flat()).not.toContain(null);
  const grid = gridOf(head.rings);
  for (const [level, tier] of TIERS.entries()) {
    const tiles = tilesOf(grid, tier);
    const slots = slotsOf(grid, tiles);
    const index = games.isLarge.indexOf(1);
    const cell = games.cells[index]!;
    const file = join(folder, "files", head.sheets[level]![slots.tile[cell]!]!);
    const at = { left: slots.column[cell]! * tier.width, top: slots.row[cell]! * tier.height, width: tier.width * 2, height: tier.height * 2 };
    // Statistics are always of a whole picture, so the cover is cut out first.
    const { channels } = await sharp(await sharp(file).extract(at).png().toBuffer()).stats();
    expect(isRed(channels.map(({ mean }) => mean)), `A large cover in the tier "${tier.name}"`).toBe(true);
  }
  expect(isRed([...games.colors.subarray(0, 3)])).toBe(true);
});

test("a single cover can be had in both sizes, wherever it hangs, and a wish for another planet gets none", async () => {
  const { file, index } = sheets.shown!;
  const large = map().games.isLarge.indexOf(1);
  const who = [large, index.size - 1, 0, 9_999_999];
  for (const tier of [1, 2] as const) {
    const covers = readCovers((await sheets.covers({ map: file, tier, who }))!.slice().buffer);
    expect(covers).toHaveLength(who.length);
    for (const cover of covers.slice(0, 3)) {
      const { width, height } = await sharp(cover).metadata();
      // A large one is as small as the others here.
      expect([width, height]).toEqual([TIERS[tier]!.width, TIERS[tier]!.height]);
      const { channels } = await sharp(cover).stats();
      expect(isRed(channels.map(({ mean }) => mean))).toBe(true);
    }
    // The others keep their order when one isn't there.
    expect(covers[3]).toHaveLength(0);
  }
  expect(await sheets.covers({ map: "map-gone.bin", tier: 1, who })).toBeNull();
  expect(await sheets.covers({ map: file, tier: 0, who })).toBeNull();
});

test("nothing is made again as long as nothing has changed, not even by a new server", async () => {
  igdb.asked.length = 0;
  await sheets.make();
  sheets = open();
  await sheets.make();
  expect(igdb.asked).toEqual([]);
  expect(sheets.shown).not.toBeNull();
});

test("another cover and a new game change only the sheets that show them", async () => {
  const before = new Set(files());
  const [{ id }] = await sql<[{ id: number }]>`update catalog set cover_image_id = 'another' where game_id = (select min(game_id) from planet_places) returning game_id as id`;
  await sql`delete from planet_places where game_id = (select max(game_id) from planet_places)`;
  await rebuildPlanet(sql, { now: new Date() });
  igdb.asked.length = 0;
  await sheets.make();
  expect(igdb.asked).toContain("another");
  const made = files().filter((name) => !before.has(name));
  // Two games on three tiers each, and the large cover that may have made room for one.
  expect(made.length).toBeLessThanOrEqual(9);
  // Whoever has the planet open still gets the old ones for a day.
  expect(files()).toEqual(expect.arrayContaining([...before]));
  expect(sheets.shown?.index.has(id)).toBe(true);
});

test("a game that IGDB has no picture of, or a broken one, keeps nobody else away", async () => {
  igdb.answer = (id) => (id === "another" ? { is: "there", bytes: Buffer.from("no picture") } : { is: "there", bytes: red });
  await sql`update catalog set cover_image_id = 'gone' where game_id = (select max(game_id) from planet_places)`;
  rmSync(folder, { recursive: true });
  sheets = open();
  await sheets.make();
  expect(sheets.shown!.sheets.flat().every(({ file }) => file !== null)).toBe(true);
});

test("around a game hang its neighbours, each with its part of a sheet, and without the game itself", async () => {
  const [{ id }] = await sql<[{ id: number }]>`select game_id as id from planet_places join games on games.id = game_id where igdb_id < ${COPY} limit 1`;
  const around = sheets.around(id)!;
  expect(around.covers.length).toBeGreaterThan(10);
  for (const { sheet, column, row } of around.covers) {
    const { file, columns, rows } = around.sheets[sheet!]!;
    expect(files()).toContain(file);
    expect(column).toBeLessThan(columns);
    expect(row).toBeLessThan(rows);
  }
  expect(around.covers.some(({ up, right }) => up === 0 && right === 0)).toBe(false);
  expect(sheets.around(id, true)!.covers.length).toBeLessThan(around.covers.length);
  expect(sheets.around(0)).toBeNull();
});

test("two sites that make the same planet at once, as while a new version comes, leave only whole files", async () => {
  const shared = mkdtempSync(join(tmpdir(), "goodplay-planet-"));
  const failures = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => {
    failures.mockRestore();
    rmSync(shared, { recursive: true, force: true });
  });
  igdb.answer = () => ({ is: "there", bytes: red });
  const both = [open(shared), open(shared)];
  await Promise.all(both.map((one) => one.make()));
  expect(failures).not.toHaveBeenCalled();
  const made = readdirSync(join(shared, "files"));
  expect(made).toContain(both[0]!.shown!.file);
  for (const name of made) expect(name).toContain(hashOf(readFileSync(join(shared, "files", name))));
});
