import { mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerBuild } from "react-router";
import { createServer } from "vite";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { serveSite } from "../app/serve.ts";
import { standInFor } from "../app/stand-in.server.ts";
import { type FakePictures, startFakePictures } from "../made-up/fake-pictures.ts";
import { addressOfSite, madeUpDatabase } from "./support/database.ts";
import { letGo } from "./support/pages.ts";

/** The finished site, with all its routes, on a port. IGDB's pictures are made up. */
const sql = await madeUpDatabase();
await sql`update catalog set cover_image_id = 'co' || game_id`;
const ids = (await sql<{ id: string }[]>`select cover_image_id as id from catalog order by game_id`).map(({ id }) => id);
const folder = mkdtempSync(join(tmpdir(), "goodplay-pictures-"));
const said: string[] = [];
let igdb: FakePictures;
let server: Server;
let address: string;

beforeAll(async () => {
  igdb = await startFakePictures();
  Object.assign(process.env, { DATABASE_URL: await addressOfSite(sql), GOODPLAY_PICTURES: folder, GOODPLAY_PICTURES_FROM: igdb.url });
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
  const build = (await vite.ssrLoadModule("virtual:react-router/server-build")) as ServerBuild;
  server = serveSite({ en: build, de: build }, { assets: "nothing-here", inFront: { proxyHeader: "X-Forwarded-For" }, log: (line) => said.push(line) }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  afterAll(async () => {
    server.close();
    await letGo();
    await vite.close();
    await igdb.close();
    rmSync(folder, { recursive: true, force: true });
  });
}, 60_000);
beforeEach(() => {
  igdb.asked.length = 0;
  igdb.instead = null;
  said.length = 0;
});

const get = (path: string, from = "198.51.100.1") => fetch(address + path, { headers: { "x-forwarded-for": from } });

test("the first visitor has it fetched, everybody after that gets ours, and a browser keeps it", async () => {
  const path = `/pictures/cover_big/${ids[0]}.jpg`;
  const [first, second] = [await get(path), await get(path)];
  expect(igdb.asked).toEqual([`GET cover_big/${ids[0]}`]);
  for (const answer of [first, second]) {
    expect(answer.status).toBe(200);
    expect(Object.fromEntries(answer.headers)).toMatchObject({
      "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable", "cross-origin-resource-policy": "same-origin", "x-content-type-options": "nosniff",
    });
    // With it a browser would fetch all pictures again after signing in.
    expect(answer.headers.get("vary") ?? "").not.toMatch(/cookie/i);
  }
  expect(await first.arrayBuffer()).toEqual(await second.arrayBuffer());
  // A page brings a hundred of them along, so they don't fill the log.
  expect(said).toEqual([]);
});

test("a picture that is asked for is new again, so that it stays", async () => {
  const file = join(folder, "cover_big", "co42.jpg");
  mkdirSync(join(folder, "cover_big"), { recursive: true });
  writeFileSync(file, "old");
  const longAgo = new Date(Date.now() - 20 * 24 * 60 * 60_000);
  utimesSync(file, longAgo, longAgo);
  expect(await (await get("/pictures/cover_big/co42.jpg")).text()).toBe("old");
  await expect.poll(() => Date.now() - statSync(file).atimeMs).toBeLessThan(60_000);
  expect(statSync(file).mtimeMs).toBeCloseTo(longAgo.getTime(), -1);
});

test.each(["/pictures/cover_big/co999999.jpg", `/pictures/original/${ids[1]}.jpg`, "/pictures/cover_big/..%2f..%2fpackage.json", "/pictures/.coming/x", `/pictures/cover_big/${ids[1]}.jpg.jpg`, "/pictures/cover_big/"])("%s isn't there, and IGDB hears nothing of it", async (path) => {
  const answer = await get(path);
  expect(answer.status).toBe(404);
  expect(answer.headers.get("cache-control") ?? "no-store").toBe("no-store");
  expect(igdb.asked).toEqual([]);
});

test("while IGDB is slow, nobody's flood of new pictures holds up a page or a picture that we have", async () => {
  await get(`/pictures/cover_big/${ids[0]}.jpg`);
  igdb.instead = { after: 1_500 };
  const flood = Promise.all(ids.slice(2, 62).flatMap((id) => ["cover_big", "cover_big_2x", "1080p"].map(async (size) => (await get(`/pictures/${size}/${id}.jpg`, "198.51.100.7")).status)));
  await expect.poll(() => igdb.asked.length).toBe(8);
  const start = performance.now();
  expect((await get(`/pictures/cover_big/${ids[0]}.jpg`)).status).toBe(200);
  expect((await get("/about")).status).toBe(200);
  expect((await get("/games")).status).toBe(200);
  // Somebody else's new picture doesn't stand behind all of theirs.
  expect(igdb.asked).toHaveLength(8);
  const other = get(`/pictures/cover_big/${ids[1]}.jpg`);
  await expect.poll(() => igdb.asked.length).toBe(9);
  expect(performance.now() - start).toBeLessThan(1_500);
  igdb.instead = null;
  expect((await other).status).toBe(200);
  expect(new Set(await flood)).toEqual(new Set([200]));
}, 30_000);

/** Its bytes, to compare them. */
const drawn = async (answer: Response) => Buffer.from(await answer.arrayBuffer());

test("a request that fails at IGDB isn't noticed", async () => {
  igdb.instead = { drops: true, times: 1 };
  expect((await get(`/pictures/1080p/${ids[1]}.jpg`)).status).toBe(200);
  expect(igdb.asked).toHaveLength(2);
});

test("a picture that IGDB doesn't give us now isn't remembered as missing, and a browser gets something to draw", async () => {
  igdb.instead = { status: 500 };
  const answer = await get(`/pictures/cover_big_2x/${ids[1]}.jpg`);
  expect([answer.status, answer.headers.get("cache-control"), answer.headers.get("retry-after"), answer.headers.get("content-type")]).toEqual([503, "no-store", "5", "image/png"]);
  expect(await drawn(answer)).toEqual(standInFor("cover_big_2x"));
  const unknown = await get("/pictures/cover_big/co999999.jpg");
  expect([unknown.status, unknown.headers.get("cache-control"), await drawn(unknown)]).toEqual([404, "no-store", standInFor("cover_big")]);
  igdb.instead = null;
  expect((await get(`/pictures/cover_big_2x/${ids[1]}.jpg`)).status).toBe(200);
});

test("odd shared picture addresses end quietly and never count as visits", async () => {
  for (const path of ["/share/word/%00", "/share/invalid.jpg?a=1", "/share/game/-2/1234567890123456.jpg", "/share/" + "a".repeat(300)]) {
    const answer = await get(path);
    expect(answer.status).toBe(404);
    expect(await answer.text()).toBe("");
  }
  expect(igdb.asked).toEqual([]);
  expect(said).toEqual([]);
});

test("an unknown game gets the short-lived start picture, never a request to IGDB", async () => {
  const answer = await get("/share/game/999999999/0123456789abcdef.jpg");
  expect(answer.headers.get("cache-control")).toBe("public, max-age=10");
  expect(answer.headers.get("content-type")).toBe("image/png");
  expect((await answer.arrayBuffer()).byteLength).toBeGreaterThan(1000);
  expect(igdb.asked).toEqual([]);
  expect(said).toEqual([]);
});
