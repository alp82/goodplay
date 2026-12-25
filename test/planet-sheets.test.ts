import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, onTestFinished, test, vi } from "vitest";
import { COVERS_AT_ONCE, readCovers, readMapFile } from "../core/planet/address.ts";
import type { Found } from "../core/pictures/index.ts";
import { gridOf, slotsOf, TIERS, tilesOf } from "../core/planet/grid.ts";
import { rebuildPlanet } from "../core/planet/index.ts";
import { Sheets } from "../core/planet/sheets.ts";
import { hashOf, type Made } from "../core/planet/work.ts";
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

test("a map that got another name with a new sheet has the same numbers, so whoever looks at it goes on getting covers", async () => {
  const old = sheets.shown!.file;
  const change = (image: string) => sql`update catalog set cover_image_id = ${image} where game_id = (select max(game_id) from planet_places)`;
  // All covers look alike here, so only a sheet that lacks one gets another name.
  igdb.answer = (id) => (id === "renewed" ? { is: "there", bytes: Buffer.from("no picture") } : { is: "there", bytes: red });
  await change("renewed");
  await sheets.make();
  igdb.answer = () => ({ is: "there", bytes: red });
  expect(sheets.shown!.file).not.toBe(old);
  expect(await sheets.isNumberedLike(old)).toBe(true);
  expect(readCovers((await sheets.covers({ map: old, tier: 1, who: [0] }))!.slice().buffer)[0]!.length).toBeGreaterThan(0);
  for (const no of ["map-gone.bin", "../state.json", ""]) expect(await sheets.isNumberedLike(no)).toBe(false);
  await change("whole");
  await sheets.make();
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
  const old = sheets.shown!.file;
  const single = async () => sheets.covers({ map: old, tier: 1, who: [0] });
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
  // Its numbers would lead to other games now.
  expect(sheets.shown!.file).not.toBe(old);
  expect(await sheets.isNumberedLike(old)).toBe(false);
  expect(await single()).toBeNull();
});

describe("single covers that no longer fit their sheet", () => {
  /** A folder of its own with the planet as it is, and what stands in its list. */
  const copyOf = () => {
    const own = mkdtempSync(join(tmpdir(), "goodplay-planet-"));
    onTestFinished(() => rmSync(own, { recursive: true, force: true }));
    cpSync(folder, own, { recursive: true });
    const list = join(own, "state.json");
    const read = () => JSON.parse(readFileSync(list, "utf8")) as { sheets: Record<string, Made> };
    return {
      own, read,
      change(by: (sheets: Record<string, Made>) => void) {
        const state = read();
        by(state.sheets);
        writeFileSync(list, JSON.stringify(state));
      },
      files: () => Object.fromEntries(Object.entries(read().sheets).flatMap(([name, { singles }]) => (singles ? [[name, singles.file]] : []))),
    };
  };
  /** How large each cover of a tier is, as a browser gets them. */
  const coversOf = async (from: Sheets, tier = 1) => {
    const { file, sheets: shown } = from.shown!;
    const who = shown[tier]!.flatMap(({ covers }) => covers.map(({ index }) => index));
    const all: number[] = [];
    for (let at = 0; at < who.length; at += COVERS_AT_ONCE) all.push(...readCovers((await from.covers({ map: file, tier, who: who.slice(at, at + COVERS_AT_ONCE) }))!.slice().buffer).map(({ length }) => length));
    return all;
  };
  /** Stops at the first sheet that has to be made, so what is there before the round ends can be seen. */
  const stopped = async (into: string, then: (sheets: Sheets) => Promise<void>) => {
    let [reached, goOn] = [() => {}, () => {}];
    const isThere = new Promise<void>((done) => (reached = done));
    const waits = new Promise<void>((done) => (goOn = done));
    const own = new Sheets({ sql, folder: into, clock: fastClock, log: () => {}, covers: { isHere: async () => true, get: async () => {
      reached();
      await waits;
      return { is: "there", bytes: red };
    } } });
    const round = own.make();
    await isThere;
    try {
      await then(own);
    } finally {
      goOn();
      await round;
    }
    return own;
  };
  const NEAR = "mid-0";

  test("those from before it was written down what they show stay, and nothing is cut again", async () => {
    const copy = copyOf();
    copy.change((all) => Object.values(all).forEach(({ singles }) => delete singles?.shows));
    const before = copy.files();
    expect(Object.keys(before).length).toBeGreaterThan(5);
    const own = open(copy.own);
    await own.make();
    expect(copy.files()).toEqual(before);
    expect(Object.values(copy.read().sheets).every(({ singles }) => singles?.shows === undefined)).toBe(true);
    expect(await coversOf(own)).not.toContain(0);
  });

  test("while a sheet gets one more game, nobody gets other covers for its own, and nothing takes memory", async () => {
    const copy = copyOf();
    const hang = (image: string | null) => sql`update catalog set cover_image_id = ${image} where game_id = (select max(game_id) from planet_places)`;
    await hang(null);
    await open(copy.own).make();
    const before = copy.read().sheets;
    await hang("yet-another");
    const taken = vi.spyOn(Buffer, "alloc");
    onTestFinished(() => taken.mockRestore());
    const isNew = (name: string) => copy.read().sheets[name]!.shows !== before[name]!.shows;
    const asked: { gone: number; missing: number; most: number }[] = [];
    // With a clock that says every sheet took a minute, visitors get each at once, long before anything is cut.
    let time = 0;
    const own = new Sheets({ sql, folder: copy.own, clock: { ...fastClock, now: () => (time += 60_000) }, log: () => {}, covers: { isHere: async () => true, get: async () => {
      // Whichever of its two sheets with single covers was made first.
      const tier = ["far", "mid", "near"].findIndex((one) => one !== "far" && Object.keys(before).some((name) => name.startsWith(one) && isNew(name)));
      if (tier > 0) {
        taken.mockClear();
        const covers = await coversOf(own, tier);
        asked.push({ gone: own.shown!.sheets[tier]!.filter(({ singles }) => !singles).length, missing: covers.filter((length) => length === 0).length, most: Math.max(...taken.mock.calls.map(([size]) => size)) });
      }
      return { is: "there", bytes: red };
    } } });
    await own.make();
    expect(asked.length).toBeGreaterThan(0);
    for (const { gone, missing, most } of asked) {
      expect(gone).toBe(1);
      expect(missing).toBeGreaterThan(0);
      expect(most).toBeLessThan(20_000_000);
    }
    const now = copy.read().sheets;
    const changed = Object.keys(now).filter(isNew);
    expect(changed).toHaveLength(3);
    for (const { file, shows, singles } of changed.filter((name) => !name.startsWith("far")).map((name) => now[name]!)) expect(singles).toMatchObject({ of: file, shows });
    expect(await coversOf(own)).not.toContain(0);
  });

  test("a list from the version before that says so wrongly is not believed, and they are cut anew", async () => {
    const copy = copyOf();
    // As that version left it: the sheet is new, and its single covers are those of another one.
    copy.change((all) => {
      all[NEAR]!.singles = { file: all["mid-1"]!.singles!.file, of: "mid-0-of-yesterday.webp" };
      all["mid-2"]!.lacks = true;
    });
    const own = await stopped(copy.own, async (now) => expect(now.shown!.sheets[1]![0]!.singles).toBeNull());
    expect(copy.read().sheets[NEAR]!.singles).toMatchObject({ of: copy.read().sheets[NEAR]!.file });
    expect(own.shown!.sheets[1]![0]!.singles).toMatch(/^one-mid-0-/);
    expect(await coversOf(own)).not.toContain(0);
  });

  test("a sheet that got a cover which was missing keeps them until they are cut again", async () => {
    const copy = copyOf();
    const file = copy.files()[NEAR]!;
    copy.change((all) => {
      Object.assign(all[NEAR]!, { lacks: true, file: "without-one.webp", singles: { file, of: "without-one.webp" } });
      all["near-0"]!.lacks = true;
    });
    const seen = new Set<string | null>();
    let time = 0;
    const own: Sheets = new Sheets({ sql, folder: copy.own, clock: { ...fastClock, now: () => (time += 60_000) }, log: () => {}, covers: { isHere: async () => true, get: async () => {
      seen.add(own.shown!.sheets[1]![0]!.singles);
      return { is: "there", bytes: red };
    } } });
    await own.make();
    expect([...seen]).toEqual([file]);
    const { file: sheet, shows, singles } = copy.read().sheets[NEAR]!;
    expect(singles).toEqual({ file, of: sheet, shows });
  });

  test.each([
    ["is cut off", (whole: Buffer) => whole.subarray(0, whole.length - 9)],
    ["is cut off within its numbers", (whole: Buffer) => whole.subarray(0, 6)],
    ["is empty", () => Buffer.alloc(0)],
    ["has nothing but zeros", (whole: Buffer) => Buffer.alloc(whole.length)],
    ["has one cover less than the sheet", (whole: Buffer) => {
      const [length, first] = [whole.readUInt32LE(0), whole.readUInt32LE(4)];
      const starts = Buffer.from(whole.subarray(4, length));
      for (let at = 0; at < starts.length; at += 4) starts.writeUInt32LE(starts.readUInt32LE(at) - first + starts.length, at);
      return Buffer.concat([starts, whole.subarray(first)]);
    }],
    ["has a cover that begins behind the next one", (whole: Buffer) => {
      const other = Buffer.from(whole);
      other.writeUInt32LE(0xfffffff0, 4);
      return other;
    }],
  ])("a file that %s takes no memory and stops nobody, and is cut anew by itself", async (_, broken) => {
    const copy = copyOf();
    const path = join(copy.own, "files", copy.files()[NEAR]!);
    const whole = readFileSync(path);
    writeFileSync(path, broken(whole));
    copy.change((all) => (all["mid-2"]!.lacks = true));
    const alloc = vi.spyOn(Buffer, "alloc");
    onTestFinished(() => alloc.mockRestore());
    const own = await stopped(copy.own, async (now) => {
      const { file, sheets: shown } = now.shown!;
      const who = shown[1]![0]!.covers.map(({ index }) => index);
      const covers = readCovers((await now.covers({ map: file, tier: 1, who: who.slice(0, COVERS_AT_ONCE) }))!.slice().buffer);
      expect(covers.every(({ length }) => length === 0)).toBe(true);
      expect(Math.max(...alloc.mock.calls.map(([size]) => size))).toBeLessThan(20_000_000);
    });
    expect(readFileSync(path).equals(whole)).toBe(true);
    expect(await coversOf(own)).not.toContain(0);
  });

  test("a broken sheet keeps no other from being cut, and is made again by the next look", async () => {
    const copy = copyOf();
    const { file } = copy.read().sheets[NEAR]!;
    writeFileSync(join(copy.own, "files", file), "no picture");
    copy.change((all) => Object.values(all).forEach((made) => delete made.singles));
    const own = open(copy.own);
    await own.make();
    expect(Object.keys(copy.files()).length).toBeGreaterThan(5);
    expect(copy.files()[NEAR]).toBeUndefined();
    await own.make();
    expect(copy.files()[NEAR]).toMatch(/^one-mid-0-/);
    expect(await coversOf(own)).not.toContain(0);
  });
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
