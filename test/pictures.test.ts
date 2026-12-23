import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { type Picture, readPicture } from "../core/pictures/address.ts";
import { PictureClient } from "../core/pictures/client.ts";
import { Pictures } from "../core/pictures/index.ts";
import { Shelf } from "../core/pictures/shelf.ts";
import { type FakePictures, MADE_UP_BYTES, startFakePictures } from "../made-up/fake-pictures.ts";
import { madeUpDatabase } from "./support/database.ts";
import { steppedClock } from "./support/world.ts";

const DAY = 24 * 60 * 60_000;
const sql = await madeUpDatabase();
await sql`update catalog set cover_image_id = 'co' || game_id`;
await sql`update games set scene_image_id = 'sc' || id, scene_kind = 'artwork', scene_width = 1920, scene_height = 1080`;
const [first, second] = (await sql<{ id: number }[]>`select game_id as id from catalog order by game_id limit 2`).map(({ id }) => id) as [number, number];

const cover: Picture = { size: "cover_big", id: `co${first}` };
const other: Picture = { size: "cover_big", id: `co${second}` };
const scene: Picture = { size: "720p", id: `sc${first}` };

let igdb: FakePictures;
let folder: string;
const said: string[] = [];
beforeEach(async () => {
  igdb = await startFakePictures();
  folder = mkdtempSync(join(tmpdir(), "goodplay-pictures-"));
});
afterEach(async () => {
  await igdb.close();
  rmSync(folder, { recursive: true, force: true });
  said.length = 0;
});
afterAll(() => sql.end());

const open = (more: Partial<ConstructorParameters<typeof Pictures>[0]> = {}) =>
  new Pictures({ sql, folder, most: 1e9, from: igdb.url, clock: steppedClock(), log: (line) => said.push(line), ...more });
const onDisk = () => readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".jpg")).toSorted();
const fileOf = ({ size, id }: Picture) => join(folder, size, `${id}.jpg`);
/** As if it had been fetched, and asked for last, so many days ago. */
function lay(picture: Picture, { asked = 0, sure = 0 }: { asked?: number; sure?: number }): void {
  mkdirSync(join(folder, picture.size), { recursive: true });
  writeFileSync(fileOf(picture), Buffer.alloc(MADE_UP_BYTES, 1));
  utimesSync(fileOf(picture), new Date(Date.now() - asked * DAY), new Date(Date.now() - sure * DAY));
}

describe("a picture", () => {
  test("is fetched once, however many want it at the same moment, and comes from our disk from then on", async () => {
    const pictures = open();
    const all = await Promise.all(Array.from({ length: 20 }, () => pictures.get(cover)));
    expect(all.every(({ is }) => is === "there")).toBe(true);
    expect((await open().get(cover)).is).toBe("there");
    expect(igdb.asked).toEqual([`GET cover_big/${cover.id}`]);
    expect(onDisk()).toEqual([`cover_big/${cover.id}.jpg`]);
  });

  test.each<[string, Picture]>([
    ["that the catalog doesn't name", { size: "cover_big", id: "co999999" }],
    ["that is wide, in the size of a cover", { size: "cover_big", id: scene.id }],
    ["that is a cover, in the size of a wide one", { size: "720p", id: cover.id }],
  ])("%s is never asked for", async (_what, picture) => {
    expect(await open().get(picture)).toEqual({ is: "none" });
    expect(igdb.asked).toEqual([]);
  });

  test("that IGDB doesn't have isn't asked for again and again", async () => {
    igdb.gone.add(`cover_big/${cover.id}`);
    const pictures = open();
    for (const _ of [1, 2, 3]) expect(await pictures.get(cover)).toEqual({ is: "none" });
    expect(igdb.asked).toHaveLength(1);
    expect(onDisk()).toEqual([]);
  });

  test("is only kept when it is one", async () => {
    igdb.instead = { body: "<html>Sorry</html>" };
    expect(await open().get(cover)).toEqual({ is: "later" });
    expect(onDisk()).toEqual([]);
  });

  test("is there also when it can't be kept", async () => {
    writeFileSync(join(folder, "none"), "");
    expect((await open({ folder: join(folder, "none") }).get(cover)).is).toBe("there");
  });
});

describe("while IGDB is away", () => {
  test("what is on our disk still comes, however old, and IGDB is soon left alone", async () => {
    lay(cover, { sure: 400, asked: 400 });
    igdb.instead = { status: 500 };
    const pictures = open();
    expect((await pictures.get(cover)).is).toBe("there");
    for (const _ of Array(30)) expect(await pictures.get(other)).toEqual({ is: "later" });
    expect(igdb.asked).toHaveLength(4);
    expect(said).toEqual(["IGDB gives us no pictures. Those that we have go on."]);
    await pictures.askAgain();
    expect(onDisk()).toEqual([`cover_big/${cover.id}.jpg`]);
  });

  test("one request goes out now and then, and when it is back everything comes again", async () => {
    let now = 0;
    const client = new PictureClient({ from: igdb.url, clock: { now: () => now, sleep: async () => {} }, log: (line) => said.push(line) });
    igdb.instead = { status: 503 };
    for (const _ of Array(10)) await client.bring(cover);
    now += 31_000;
    igdb.instead = { status: 503, after: 20 };
    await Promise.all(Array.from({ length: 10 }, () => client.bring(cover)));
    expect(igdb.asked).toHaveLength(5);
    now += 31_000;
    igdb.instead = null;
    expect((await client.bring(cover)).is).toBe("there");
    expect((await client.bring(cover)).is).toBe("there");
    expect(said).toHaveLength(2);
  });
});

test("a page full of new covers comes at once, and the whole catalog only at a polite pace", async () => {
  const clock = steppedClock();
  const client = new PictureClient({ from: igdb.url, clock });
  const ask = (times: number) => Promise.all(Array.from({ length: times }, () => client.isThere(cover)));
  await ask(1_000);
  expect(clock.now()).toBe(0);
  await ask(200);
  expect(clock.now()).toBeCloseTo(10_000, -2);
});

describe("the folder", () => {
  test("stays below its limit, and what nobody has asked for the longest goes first", async () => {
    const all = Array.from({ length: 10 }, (_, age): Picture => ({ size: "cover_big", id: `old${age}` }));
    for (const [age, picture] of all.entries()) lay(picture, { asked: age, sure: 10 - age });
    const pictures = open({ most: 8 * MADE_UP_BYTES });
    await pictures.makeRoom();
    expect(onDisk()).toEqual(all.slice(0, 7).map(({ id }) => `cover_big/${id}.jpg`));
    expect(said[0]).toContain("3 that nobody has asked for lately are gone");

    // Whoever is asked for again is new again, and the next ones make the server look by itself.
    await pictures.get(all[6]!);
    await pictures.get(cover);
    await pictures.get(other);
    await expect.poll(() => onDisk().length).toBe(7);
    expect(onDisk()).toContain(`cover_big/${all[6]!.id}.jpg`);
    expect(onDisk()).not.toContain(`cover_big/${all[5]!.id}.jpg`);
  });

  test("leaves room on the disk for everybody else, whatever its limit says", async () => {
    for (const picture of [cover, other, scene]) lay(picture, {});
    vi.spyOn(Shelf.prototype, "free").mockResolvedValueOnce(2_000_000_000).mockResolvedValueOnce(2_000_000_000 - MADE_UP_BYTES);
    const pictures = open();
    await pictures.makeRoom();
    expect(onDisk()).toHaveLength(3);
    await pictures.makeRoom();
    expect(onDisk()).toHaveLength(1);
  });

  test("keeps nothing that IGDB or the catalog has given up, and asks about nothing that is younger than 25 days", async () => {
    const [stays, young, unknown] = [scene, { size: "528" as never, id: "x" }, { size: "cover_big" as const, id: "co999999" }];
    lay(cover, { sure: 26 });
    lay(stays, { sure: 26, asked: 3 });
    lay(other, { sure: 24 });
    lay(unknown, { sure: 26 });
    lay(young, { sure: 400 });
    igdb.gone.add(`cover_big/${cover.id}`);
    const pictures = open();
    await pictures.askAgain();
    expect(igdb.asked.toSorted()).toEqual([`HEAD 720p/${stays.id}`, `HEAD cover_big/${cover.id}`]);
    expect(onDisk()).toEqual(["528/x.jpg", `720p/${stays.id}.jpg`, `cover_big/${other.id}.jpg`].toSorted());
    // It was asked for as long ago as before.
    expect((Date.now() - statSync(fileOf(stays)).atimeMs) / DAY).toBeCloseTo(3, 1);
    await pictures.askAgain();
    expect(igdb.asked).toHaveLength(2);
  });
});

test.each([
  ["cover_big", "co1abc.jpg", true], ["1080p_2x", "sc6xyz.jpg", true],
  ["cover_big", "co1abc.png", false], ["original", "co1abc.jpg", false], ["cover_big", "../../settings.jpg", false], ["cover_big", "CO1.jpg", false],
  ["cover_big", `${"a".repeat(41)}.jpg`, false], ["cover_big", "co1.jpg?x=.jpg", false], ["constructor", "co1.jpg", false],
])("%s/%s is an address of ours: %s", (size, file, isOurs) => {
  expect(readPicture(size, file) !== null).toBe(isOurs);
});
