import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { serveSite } from "../app/serve.ts";
import { takeLibraryCall } from "../core/steam/allowance.ts";
import { ownedGames } from "../core/steam/client.ts";
import { matchLibrary, steamCatalog } from "../core/steam/library.ts";
import { madeUpAppId } from "../made-up/catalog.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { type Browser, newAddress, newNumber, openSite, type Site } from "./support/accounts.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
const folder = mkdtempSync(join(tmpdir(), "library-"));
const game = (appid: number, playtime_forever?: number) => ({ appid, playtime_forever });
const library = (...games: unknown[]) => ({ response: { game_count: games.length, games } });
const cover = (id: number) => ({ id, name: "Game " + id, coverImageId: null });
const catalog = new Map([[101, cover(1)], [102, cover(2)], [103, cover(1)]]);
const path = "/steam-games";
const key = "a made up value";
const app = Number(madeUpAppId(22));
const calls: string[] = [];
let site: Site;
let fail = false;

beforeAll(async () => {
  await loadMadeUpCatalog(sql);
  site = await openSite(sql);
  vi.stubEnv("GOODPLAY_STEAM_CALLS", join(folder, "calls"));
  vi.stubEnv("STEAM_WEB_API_KEY", key);
  const local = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname !== "api.steampowered.com") return local(input, init);
    const number = url.searchParams.get("steamid")!;
    calls.push(number);
    if (fail) throw new Error([url.href, key, app, "a secret game"].join(" "));
    if (url.pathname !== "/IPlayerService/GetOwnedGames/v1/" || url.searchParams.has("key") || new Headers(init?.headers).get("x-webapi-key") !== key) return new Response(null, { status: 400 });
    return Response.json(library(game(app, 87)));
  });
}, 60_000);

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(folder, { recursive: true, force: true });
});

test("only played, matched games, by total minutes across ports, no opinion", async () => {
  const games = matchLibrary(library(game(101, 28), game(103, 45), game(102, 72), game(104, 99)), catalog);
  expect(games).toEqual({ status: "played", games: [{ ...cover(1), minutes: 73 }, { ...cover(2), minutes: 72 }] });
  expect(matchLibrary(library(game(101, 0), game(102, 1)), catalog)).toEqual({ status: "played", games: [{ ...cover(2), minutes: 1 }] });
  const from = await steamCatalog(sql);
  expect(from.has(app)).toBe(true);
  expect(from.has(0)).toBe(false);
});

test.each([
  [{ response: {} }, "private"], [{ response: { game_count: 0 } }, "empty"], [library(), "empty"],
  [library(game(101)), "hidden"], [library(game(101, 0)), "hidden"], [library(game(104, 3)), "unmatched"],
  [null, "offline"], [{ response: { game_count: 3 } }, "offline"], [library(null), "offline"],
  [library(game(1, -1)), "offline"], [library(game(1.5)), "offline"], [library(game(101), game(101)), "offline"],
  [library({ appid: "101" }), "offline"], [library({ appid: 101, playtime_forever: "1" }), "offline"],
])("a short answer for %j", (answer, status) => {
  expect(matchLibrary(answer, catalog)).toEqual({ status });
});

const ask = (browser: Browser, step = "start") => browser.press(path, {}, { "x-goodplay-steam": step });
async function visit(browser: Browser, id: string | null) {
  const { login } = await (await ask(browser)).json();
  site.ways.visitor = id ? { id } : null;
  return site.ways.visit(login);
}

test("one trip for a guest, only this browser, no account, no replay even with the old cookie", async () => {
  const [person, browser, before] = [newNumber(), site.browser(), await sql`select id from accounts`];
  const back = await visit(browser, person);
  const cookie = new Map(browser.cookies);
  expect((await site.browser().get(back)).headers.get("location")).toBe("/for-you?steam=cancelled");
  const returned = await browser.get(back);
  expect(returned.headers.get("location")).toBe("/for-you?steam=return");
  expect(returned.headers.get("referrer-policy")).toBe("no-referrer");
  expect(calls).not.toContain(person);
  const finish = new Map(browser.cookies);
  const first = await ask(browser, "return");
  expect(first.headers.get("cache-control")).toBe("no-store");
  expect(await first.json()).toMatchObject({ status: "played", games: [{ minutes: 87 }] });
  for (const [k, v] of finish) browser.cookies.set(k, v);
  expect(await (await ask(browser, "return")).json()).toEqual({ status: "cancelled" });
  for (const [k, v] of cookie) browser.cookies.set(k, v);
  expect((await browser.get(back)).headers.get("location")).toBe("/for-you?steam=cancelled");
  expect(calls.filter((id) => id === person)).toHaveLength(1);
  expect(await sql`select id from accounts`).toEqual(before);
});

test("a forged, cancelled or expired answer and a foreign request cannot read a library", async () => {
  const [person, browser] = [newNumber(), site.browser()];
  const forged = new URL(await visit(browser, person));
  forged.searchParams.set("openid.sig", "made-up");
  expect((await browser.get(forged.href)).headers.get("location")).toBe("/for-you?steam=cancelled");
  expect((await browser.get(await visit(browser, null))).headers.get("location")).toBe("/for-you?steam=cancelled");
  const back = await visit(browser, person);
  const time = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 301_000);
  try {
    expect((await browser.get(back)).headers.get("location")).toBe("/for-you?steam=cancelled");
  } finally {
    time.mockRestore();
  }
  expect((await browser.press(path, {}, { origin: "https://elsewhere.example", "x-goodplay-steam": "start" })).status).toBe(403);
  expect(calls).not.toContain(person);
});

test("signing in another way still needs a visit, and bringing games never connects Steam", async () => {
  const browser = await site.browser().comeByMail(newAddress());
  const before = await sql`select id from account_ways order by id`;
  await browser.get(await visit(browser, newNumber()));
  expect(await (await ask(browser, "return")).json()).toMatchObject({ status: "played" });
  expect(await sql`select id from account_ways order by id`).toEqual(before);
});

test("a connected player goes straight to the games and the session stays unchanged", async () => {
  const [person, browser] = [newNumber(), site.browser()];
  await browser.comeWith("steam", { id: person });
  const before = await sql`select * from account_sessions`;
  expect(await (await ask(browser)).json()).toMatchObject({ status: "played" });
  expect(calls.filter((id) => id === person)).toHaveLength(1);
  expect(await sql`select * from account_sessions`).toEqual(before);
});

test("limits before asking, by network and for all processes", async () => {
  const browser = site.browser();
  for (let at = 0; at < 6; at++) expect(await (await ask(browser)).json()).toHaveProperty("login");
  expect(await (await ask(site.browser(browser.network))).json()).toEqual({ status: "busy" });
  for (let at = 0; at < 99; at++) expect(await takeLibraryCall(folder, 0)).toBe(true);
  expect((await Promise.all([takeLibraryCall(folder, 0), takeLibraryCall(folder, 0)])).filter(Boolean).length).toBeLessThanOrEqual(1);
  expect(await takeLibraryCall(folder, 0)).toBe(false);
  expect(await takeLibraryCall(folder, 3_600_000)).toBe(true);
});

test("a failed request and a callback leave no number, key, address or game in errors or logs", async () => {
  const logs: string[] = [];
  const server = serveSite(site.build, { assets: "nothing-here", log: (line) => logs.push(line) }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const person = newNumber();
  const address = "http://localhost:" + (server.address() as AddressInfo).port;
  const spies = (["error", "log", "warn"] as const).map((method) => vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args.join(" "))));
  fail = true;
  try {
    const redirect = await fetch(address + path + "?openid.claimed_id=" + person, { redirect: "manual" });
    expect(redirect.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await ownedGames(person, key)).toBeNull();
    const browser = site.browser();
    await browser.get(await visit(browser, person));
    expect(await (await ask(browser, "return")).json()).toEqual({ status: "offline" });
    expect(logs).toContainEqual(expect.stringMatching(/^GET \/steam-games 303 /));
    for (const secret of [person, key, "steampowered.com", String(app), "a secret game"]) expect(logs.join(" ")).not.toContain(secret);
  } finally {
    fail = false;
    for (const spy of spies) spy.mockRestore();
    server.close();
  }
});

test("an OpenID answer number works only once, even on another trip", async () => {
  const browser = site.browser();
  site.ways.nonce = new Date().toISOString().slice(0, 19) + "Ztwice";
  try {
    expect((await browser.get(await visit(browser, newNumber()))).headers.get("location")).toBe("/for-you?steam=return");
    expect((await browser.get(await visit(browser, newNumber()))).headers.get("location")).toBe("/for-you?steam=cancelled");
  } finally {
    site.ways.nonce = null;
  }
});

test("no key means no button and no way in", async () => {
  const browser = site.browser();
  vi.stubEnv("STEAM_WEB_API_KEY", "");
  try {
    expect(await (await browser.get("/for-you")).text()).not.toContain("Bring Steam games");
    expect((await ask(browser)).status).toBe(403);
  } finally {
    vi.stubEnv("STEAM_WEB_API_KEY", key);
  }
});

test("an oversized stream, invalid JSON and a refusal are dropped without a retry", async () => {
  const mock = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(new Uint8Array(12_000_001)))
    .mockResolvedValueOnce(new Response("broken"))
    .mockResolvedValueOnce(new Response("private", { status: 429 }));
  try {
    for (let at = 0; at < 3; at++) expect(await ownedGames(newNumber(), key)).toBeNull();
    expect(mock).toHaveBeenCalledTimes(3);
    expect(mock.mock.calls[0]?.[1]).toMatchObject({ redirect: "error", cache: "no-store", signal: expect.any(AbortSignal) });
  } finally {
    mock.mockRestore();
  }
});
