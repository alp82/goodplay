import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { currentVersion, forgetOld, newVersion, shareFiles, switchTo, versionBefore, versions } from "../core/builds.ts";

const folder = () => {
  const made = mkdtempSync(join(tmpdir(), "goodplay-builds-"));
  undo.push(() => rmSync(made, { recursive: true, force: true }));
  return made;
};
const undo: (() => unknown)[] = [];
afterEach(async () => {
  for (const one of undo.splice(0).toReversed()) await one();
});

/** A site of three addresses. /slow takes a moment, and /die ends the server in the middle of its work. */
const madeUpSite = (says: string) => `
const answer = (id, path, loader) => ({ [id]: { id, path, module: { loader } } });
export const routes = {
  ...answer("name", "name", () => new Response(${JSON.stringify(says)})),
  ...answer("slow", "slow", () => new Promise((resolve) => setTimeout(() => resolve(new Response("finished by ${says}")), 700))),
  ...answer("die", "die", () => process.kill(process.pid, "SIGKILL")),
};
export const [entry, assets, routeDiscovery, future] = [{ module: {} }, { routes: {}, entry: {} }, { mode: "initial", manifestPath: "/none" }, {}];
export const [ssr, prerender, isSpaMode, publicPath, assetsBuildDirectory] = [true, [], false, "/", "none"];
`;

function build(builds: string, version: string, code = madeUpSite(version)): void {
  mkdirSync(join(builds, version, "server"), { recursive: true });
  mkdirSync(join(builds, version, "client/assets"), { recursive: true });
  writeFileSync(join(builds, version, "server/index.js"), code);
  writeFileSync(join(builds, version, "client/assets", `${version}.js`), "");
  switchTo(builds, version);
}

const [OLD, NEW] = ["20261223-100000-aaaaaaa", "20261223-110000-bbbbbbb"];

describe("versions", () => {
  test("are named after their time and their commit", () => {
    expect(newVersion(new Date("2026-12-23T14:15:16.789Z"), "655b303")).toBe("20261223-141516-655b303");
    expect(newVersion(new Date("2026-12-23T14:15:16.789Z"), null)).toBe("20261223-141516");
  });

  test("go back one at a time, and the oldest are thrown away, but never the current one", () => {
    const builds = folder();
    expect([currentVersion(builds), versionBefore(builds), versions(join(builds, "none"))]).toEqual([null, null, []]);
    const all = [1, 2, 3, 4, 5].map((hour) => `20261223-0${hour}0000-aaaaaaa`);
    for (const version of all) build(builds, version);
    switchTo(builds, versionBefore(builds)!);
    expect(currentVersion(builds)).toBe(all[3]);
    switchTo(builds, all[0]!);
    expect(versionBefore(builds)).toBeNull();
    expect(forgetOld(builds)).toEqual([all[2], all[1]]);
    expect(versions(builds)).toEqual([all[4], all[3], all[0]]);
    expect(currentVersion(builds)).toBe(all[0]);
  });

  test("without their server are no version", () => {
    const builds = folder();
    build(builds, OLD);
    build(builds, NEW);
    rmSync(join(builds, NEW, "server"), { recursive: true });
    expect(currentVersion(builds)).toBeNull();
  });

  test("leave their files where the next container finds them, for the last three", () => {
    const [builds, shared] = [folder(), folder()];
    for (const hour of [1, 2, 3, 4]) {
      const version = `20261223-0${hour}0000-aaaaaaa`;
      build(builds, version);
      shareFiles(shared, join(builds, version));
      shareFiles(shared, join(builds, version));
    }
    expect(versions(shared)).toEqual(["20261223-040000-aaaaaaa", "20261223-030000-aaaaaaa", "20261223-020000-aaaaaaa"]);
  });
});

const freePort = () => new Promise<number>((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address() as { port: number };
    server.close(() => resolve(port));
  });
});

interface Started {
  keeper: ChildProcess;
  said: () => string;
  ended: Promise<number | null>;
  get: (path: string) => Promise<Response>;
  /** What /name answers, or null while nobody does. */
  name: () => Promise<string | null>;
}

async function start(builds: string, port?: number): Promise<Started> {
  const on = port ?? (await freePort());
  const keeper = spawn(process.execPath, ["cli/serve.ts"], { env: { PATH: process.env.PATH, PORT: String(on), GOODPLAY_BUILDS: builds, DATABASE_URL: "postgres://nobody@127.0.0.1:1/none" } });
  let text = "";
  for (const stream of [keeper.stdout, keeper.stderr]) stream.on("data", (data) => (text += String(data)));
  const ended = new Promise<number | null>((resolve) => keeper.once("exit", resolve));
  undo.push(() => {
    keeper.kill("SIGKILL");
    return ended;
  });
  // A connection that stays open would go on to the old server.
  const get = (path: string) => fetch(`http://127.0.0.1:${on}${path}`, { headers: { connection: "close" } });
  return { keeper, said: () => text, ended, get, name: () => get("/name").then((answer) => answer.text(), () => null) };
}
const SOON = { timeout: 15_000, interval: 20 };

describe.skipIf(process.platform !== "linux")("the site", () => {
  test("starts again after it was killed", async () => {
    const builds = folder();
    build(builds, OLD);
    const site = await start(builds);
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    expect(await site.get("/die").catch(() => null), "Nobody answers any more").toBeNull();
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    expect(site.said()).toContain("The server has ended (SIGKILL). It starts again.");
  }, 40_000);

  test("changes over to a new version while everybody gets an answer, and old pages still find their files", async () => {
    const builds = folder();
    build(builds, OLD);
    const site = await start(builds);
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    build(builds, NEW);
    expect(await site.name()).toBe(OLD);

    const underWay = site.get("/slow").then((answer) => answer.text());
    site.keeper.kill("SIGHUP");
    // Many at once, because the danger is for whoever stands in line while the old server closes.
    const seen: (string | null)[] = [];
    const comeAgain = async () => {
      while (seen.filter((name) => name === NEW).length < 300) seen.push(await site.name());
    };
    await Promise.all(Array.from({ length: 20 }, comeAgain));
    expect(await underWay).toBe(`finished by ${OLD}`);
    expect(new Set(seen)).toEqual(new Set([OLD, NEW]));
    for (const version of [OLD, NEW]) expect((await site.get(`/assets/${version}.js`)).status).toBe(200);
    expect((await site.get("/assets/of-nobody.js")).status).toBe(404);
  }, 40_000);

  test("goes on with the old version when the new one doesn't start", async () => {
    const builds = folder();
    build(builds, OLD);
    const site = await start(builds);
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    build(builds, NEW, "throw new Error('broken')");
    site.keeper.kill("SIGHUP");
    await vi.waitFor(() => expect(site.said()).toContain("The new version didn't start"), SOON);
    expect(await site.name()).toBe(OLD);
  }, 40_000);

  test("finishes what is under way when it is stopped", async () => {
    const builds = folder();
    build(builds, OLD);
    const site = await start(builds);
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    const underWay = site.get("/slow").then((answer) => answer.text());
    await new Promise((resolve) => setTimeout(resolve, 100));
    site.keeper.kill("SIGTERM");
    expect(await underWay).toBe(`finished by ${OLD}`);
    expect(await site.ended).toBe(0);
    expect(await site.name()).toBeNull();
  }, 40_000);

  test("says at once what is wrong from the start", async () => {
    const [builds, port] = [folder(), await freePort()];
    const without = await start(builds, port);
    expect(await without.ended).toBe(1);
    expect(without.said()).toContain("There is no build yet");
    build(builds, OLD);
    const first = await start(builds, port);
    await vi.waitFor(async () => expect(await first.name()).toBe(OLD), SOON);
    const second = await start(builds, port);
    expect(await second.ended).toBe(1);
    expect(second.said()).toContain(`Something else is on port ${port} already.`);
  }, 40_000);
});
