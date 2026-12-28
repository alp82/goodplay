import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, type TestContext, test, vi } from "vitest";
import { switchTo } from "../core/builds.ts";
import { addressOfSite, testDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await testDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
/** Asked for once, because the database refuses two that give the same rights at the same moment. */
let address: string;
beforeAll(async () => {
  open = await openSite(sql);
  address = await addressOfSite(sql);
}, 60_000);

test("a catalog without any fingerprints is ready, because there is nothing to wait for", async () => {
  await vi.waitFor(async () => expect((await open("/ready")).status).toBe(200), { timeout: 10_000, interval: 100 });
});

const VERSION = "20261224-100000-aaaaaaa";
/** A site with a full line for pages. It has read its fingerprints as soon as there is a file that says so. */
const madeUpSite = (read: string) => `
import { existsSync, appendFileSync } from "node:fs";
const answer = (path, loader) => ({ [path]: { id: path, path, module: { loader } } });
export const routes = {
  ...answer("about", () => new Response("busy", { status: 503 })),
  ...answer("ready", () => (appendFileSync(${JSON.stringify(`${read}-asked`)}, "."), new Response(null, { status: existsSync(${JSON.stringify(read)}) ? 200 : 503 }))),
};
export const [entry, assets, routeDiscovery, future] = [{ module: {} }, { routes: {}, entry: {} }, { mode: "initial", manifestPath: "/none" }, {}];
export const [ssr, prerender, isSpaMode, publicPath, assetsBuildDirectory] = [true, [], false, "/", "none"];
`;

const freePort = () => new Promise<number>((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address() as { port: number };
    server.close(() => resolve(port));
  });
});

/** The site's container with a made-up site. `last` is the one that had visitors before. These tests run side by side, so each brings its own `onTestFinished`. */
async function begin({ onTestFinished }: TestContext, last: string | null) {
  const folder = mkdtempSync(join(tmpdir(), "goodplay-container-"));
  const [read, noted] = [join(folder, "read"), join(folder, "last-container")];
  for (const part of ["", "de"]) {
    mkdirSync(join(folder, VERSION, part, "server"), { recursive: true });
    writeFileSync(join(folder, VERSION, part, "server/index.js"), madeUpSite(read));
  }
  switchTo(folder, VERSION);
  if (last) writeFileSync(noted, last);
  const env = { ...process.env, GOODPLAY_PART: "site", DATABASE_URL: address, GOODPLAY_BUILDS: folder, GOODPLAY_LAST_CONTAINER: noted, TMPDIR: folder, PORT: String(await freePort()) };
  const container = spawn(process.execPath, ["cli/container.ts"], { env, stdio: "ignore" });
  onTestFinished(async () => {
    const ended = new Promise((resolve) => container.once("exit", resolve));
    container.kill("SIGTERM");
    await ended;
    rmSync(folder, { recursive: true, force: true });
  }, 20_000);
  return { read, noted: () => readFileSync(noted, "utf8"), isWell: () => existsSync(join(folder, "well")), asked: () => (existsSync(`${read}-asked`) ? readFileSync(`${read}-asked`, "utf8").length : 0) };
}

const SOON = { timeout: 20_000, interval: 50 };

test.concurrent("a new container gets visitors only once its site has read the fingerprints", async (context) => {
  const { read, noted, isWell, asked } = await begin(context, "the one before");
  await vi.waitFor(() => expect(asked()).toBeGreaterThan(2), SOON);
  expect(isWell()).toBe(false);
  expect(noted()).toBe("the one before");
  writeFileSync(read, "");
  await vi.waitFor(() => expect(isWell()).toBe(true), SOON);
  await vi.waitFor(() => expect(noted()).toBe(hostname()), SOON);
}, 60_000);

test.concurrent("the same container gets them at once when it starts again, because no other one has them", async (context) => {
  const { isWell, asked } = await begin(context, hostname());
  await vi.waitFor(() => expect(isWell()).toBe(true), SOON);
  expect(asked()).toBe(0);
}, 60_000);
