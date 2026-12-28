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
  ...answer("feel", "feel/*", () => new Response("feel")),
  ...answer("name", "name", () => new Response(${JSON.stringify(says)})),
  ...answer("slow", "slow", () => new Promise((resolve) => setTimeout(() => resolve(new Response("finished by ${says}")), 700))),
  ...answer("die", "die", () => process.kill(process.pid, "SIGKILL")),
};
export const [entry, assets, routeDiscovery, future] = [{ module: {} }, { routes: {}, entry: {} }, { mode: "initial", manifestPath: "/none" }, {}];
export const [ssr, prerender, isSpaMode, publicPath, assetsBuildDirectory] = [true, [], false, "/", "none"];
`;

function build(builds: string, version: string, code = madeUpSite(version)): void {
  for (const part of ["", "de"]) mkdirSync(join(builds, version, part, "server"), { recursive: true });
  mkdirSync(join(builds, version, "client/assets"), { recursive: true });
  writeFileSync(join(builds, version, "server/index.js"), code);
  writeFileSync(join(builds, version, "de/server/index.js"), `${madeUpSite(`${version} auf Deutsch`)}export const basename = "/de";`);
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

  test("leave their files also when somebody goes back to an old one, and it keeps them when the next one comes", () => {
    const [builds, shared] = [folder(), folder()];
    const [first, , , , fifth, sixth] = [1, 2, 3, 4, 5, 6].map((hour) => `20261223-0${hour}0000-aaaaaaa`);
    const begin = (version: string, minute: number) => {
      vi.setSystemTime(new Date(2026, 11, 23, 12, minute));
      build(builds, version);
      shareFiles(shared, join(builds, version));
    };
    vi.useFakeTimers({ toFake: ["Date"] });
    undo.push(() => vi.useRealTimers());
    for (const hour of [1, 2, 3, 4, 5]) begin(`20261223-0${hour}0000-aaaaaaa`, hour);
    begin(first!, 6);
    expect(versions(shared)).toContain(first);
    begin(sixth!, 7);
    expect(versions(shared)).toEqual([sixth, fifth, first]);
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
  const keeper = spawn(process.execPath, ["cli/serve.ts"], { env: { ...process.env, PORT: String(on), GOODPLAY_BUILDS: builds, DATABASE_URL: "postgres://nobody@127.0.0.1:1/none" } });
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

describe("two versions side by side, as while a server changes over", () => {
  /** A page of its version, with its files as a real one has them. */
  const withPage = (version: string) => madeUpSite(version).replace("...answer(\"slow\"", `...answer("page", "page", () => new Response('<script src="/assets/${version}.js"></script><link href="/assets/${version}.css">')),\n  ...answer("slow"`);
  async function begin(builds: string, shared: string, version: string) {
    build(builds, version, withPage(version));
    writeFileSync(join(builds, version, "client/assets", `${version}.css`), "");
    writeFileSync(join(builds, version, "client/assets", `share-${version}.png`), "");
    const port = await freePort();
    // Each container has its own version and nothing else, so only the shared folder can have the other one's files.
    const env = { ...process.env, NODE_ENV: "production", PORT: String(port), GOODPLAY_SHARED_FILES: shared, DATABASE_URL: "postgres://nobody@127.0.0.1:1/none" };
    const server = spawn(process.execPath, ["app/serve.ts", join(builds, version)], { env, stdio: "ignore" });
    const ended = new Promise((resolve) => server.once("exit", resolve));
    undo.push(() => (server.kill("SIGKILL"), ended));
    const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`);
    await vi.waitFor(async () => expect((await get("/name")).status).toBe(200), SOON);
    return get;
  }

  test("each gives out all files of the other one's pages, also of the one that came later", async () => {
    const shared = folder();
    const old = await begin(folder(), shared, OLD);
    const fallback = await old(`/assets/share-${OLD}.png`);
    expect(fallback.headers.get("cache-control")).toBe("public, max-age=10");
    // Somebody asks for what isn't there all the time.
    const missing = await old("/assets/of-nobody.js");
    expect([missing.status, missing.headers.get("cache-control")]).toEqual([404, "no-store"]);
    const next = await begin(folder(), shared, NEW);
    // It has just looked, and does so once a second at most. A real version leaves its files seconds before anybody sees its pages.
    await vi.waitFor(async () => expect((await old(`/assets/${NEW}.js`)).status).toBe(200), { timeout: 5_000, interval: 100 });
    for (const [page, files] of [[next, old], [old, next]] as const) {
      const wanted = [...(await (await page("/page")).text()).matchAll(/(?:src|href)="([^"]+)"/g)].map(([, path]) => path!);
      expect(wanted).toHaveLength(2);
      for (const path of wanted) {
        const file = await files(path);
        expect([path, file.status, file.headers.get("cache-control")]).toEqual([path, 200, "public, max-age=31536000, immutable"]);
      }
    }
  }, 40_000);
});

describe.skipIf(process.platform !== "linux")("the site", () => {
  test("answers below /de with its German build, and everywhere else with the English one", async () => {
    const builds = folder();
    build(builds, OLD);
    const site = await start(builds);
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    expect(await (await site.get("/de/name")).text()).toBe(`${OLD} auf Deutsch`);
  }, 40_000);

  test("starts again after it was killed", async () => {
    const builds = folder();
    build(builds, OLD);
    const site = await start(builds);
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    expect(await site.get("/die").catch(() => null), "Nobody answers any more").toBeNull();
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    expect(site.said()).toContain("The server has ended (SIGKILL). It starts again.");
  }, 40_000);

  test("writes a line for each answer, and never what somebody looks for", async () => {
    const builds = folder();
    build(builds, OLD);
    const site = await start(builds);
    await vi.waitFor(async () => expect(await site.name()).toBe(OLD), SOON);
    for (const path of ["/feel/secret/secret-2?words=secret", "/feel/secret.data", "/Feel//secret", "/planet/words/wall/secret", "/Planet/words/secret"]) await site.get(path);
    await site.get("/name?q=a+secret+wish&genre=secret");
    await vi.waitFor(() => expect(site.said().match(/GET \/name 200/g)?.length).toBeGreaterThan(1), SOON);
    expect(site.said().match(/GET \/feel 200/g)).toHaveLength(3);
    expect(site.said()).not.toMatch(/secret|\?/);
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

test("the supervisor gets a local answer without asking for a page", async () => {
  const builds = folder();
  build(builds, OLD);
  const { get, name } = await start(builds);
  await expect.poll(name, SOON).toBe(OLD);
  expect((await get("/live")).status).toBe(204);
});
