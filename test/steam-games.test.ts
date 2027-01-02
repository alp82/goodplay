import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
import { type Browser, HOME, newAddress, newNumber, openSite, type Site } from "./support/accounts.ts";
import { testDatabase } from "./support/database.ts";
import { openSite as anotherSite } from "./support/pages.ts";

const sql = await testDatabase();
const folder = mkdtempSync(join(tmpdir(), "library-"));
const game = (appid: number, playtime_forever?: number) => ({ appid, playtime_forever });
const library = (...games: unknown[]) => ({ response: { game_count: games.length, games } });
const catalog = new Map([[101, 1], [102, 2], [103, 1]]);
const path = "/steam-games";
const key = "a made up value";
const app = Number(madeUpAppId(22));
const calls: string[] = [];
let site: Site;
let other: Awaited<ReturnType<typeof anotherSite>>;
let fail = false;

beforeAll(async () => {
  await loadMadeUpCatalog(sql);
  vi.stubEnv("STEAM_WEB_API_KEY", "");
  vi.stubEnv("STEAM_WEB_API_KEY_FILE", "");
  site = await openSite(sql);
  other = await anotherSite(sql);
  vi.stubEnv("GOODPLAY_STEAM_CALLS", join(folder, "calls"));
  vi.stubEnv("STEAM_WEB_API_KEY", key);
  const local = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname !== "api.steampowered.com") return local(input, init);
    const number = url.searchParams.get("steamid")!;
    calls.push(number);
    if (fail) throw new Error([url.href, "STEAM_WEB_API_KEY=" + new Headers(init?.headers).get("x-webapi-key"), app, "a secret game"].join(" "));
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
  expect(games).toEqual({ status: "played", games: [{ id: 1, minutes: 73 }, { id: 2, minutes: 72 }] });
  expect(matchLibrary(library(game(101, 0), game(102, 1)), catalog)).toEqual({ status: "played", games: [{ id: 2, minutes: 1 }] });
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
  const step = claim(returned);
  expect(step).toMatch(/^[a-f0-9]{48}$/);
  expect(returned.headers.get("referrer-policy")).toBe("no-referrer");
  expect(calls).not.toContain(person);
  const finish = new Map(browser.cookies);
  const first = await ask(browser, step);
  expect(first.headers.get("cache-control")).toBe("no-store");
  expect(await first.json()).toMatchObject({ status: "played", games: [{ minutes: 87 }] });
  for (const [k, v] of finish) browser.cookies.set(k, v);
  expect(await (await ask(browser, step)).json()).toEqual({ status: "cancelled" });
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

test("signing in another way still needs a visit, and importing games never adds Steam as a sign-in method", async () => {
  const browser = await site.browser().comeByMail(newAddress());
  const before = await sql`select id from account_ways order by id`;
  const step = claim(await browser.get(await visit(browser, newNumber())));
  expect(await (await ask(browser, step)).json()).toMatchObject({ status: "played" });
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
  const server = serveSite({ en: site.build, de: site.build }, { assets: "nothing-here", log: (line) => logs.push(line) }).listen(0, "127.0.0.1");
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
    const step = claim(await browser.get(await visit(browser, person)));
    expect(await (await ask(browser, step)).json()).toEqual({ status: "offline" });
    expect(logs).toContainEqual(expect.stringMatching(/"msg":"GET \/steam-games 303 /));
    for (const secret of [person, "STEAM_WEB_API_KEY", key, "steampowered.com", String(app), "a secret game"]) expect(logs.join(" ")).not.toContain(secret);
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
    expect(claim(await browser.get(await visit(browser, newNumber())))).toMatch(/^[a-f0-9]{48}$/);
    expect((await browser.get(await visit(browser, newNumber()))).headers.get("location")).toBe("/for-you?steam=cancelled");
  } finally {
    site.ways.nonce = null;
  }
});

test("the site starts with an empty Coolify key, without import buttons or a way in", async () => {
  const browser = site.browser();
  vi.stubEnv("STEAM_WEB_API_KEY", "");
  try {
    const page = await browser.get("/for-you");
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Games for you");
    expect(html).not.toContain("Connect Steam");
    expect(html).toContain("Where do you play?");
    expect(html).toContain("Deutsch");
    expect(html).toContain('class="setup-done"');
    expect((await ask(browser)).status).toBe(403);
  } finally {
    vi.stubEnv("STEAM_WEB_API_KEY", key);
  }
  const enabled = await (await browser.get("/for-you")).text();
  expect(enabled).toContain("Connect Steam");
  expect(enabled).not.toContain(key);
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

function claim(response: Response) {
  return new URL(response.headers.get("location")!, HOME).searchParams.get("steam")!;
}

test.each([true, false])("two Steam tabs can return independently, first started finishes first: %s", async (inOrder) => {
  const browser = site.browser();
  const people = [newNumber(), newNumber()];
  const trips = [await visit(browser, people[0]!), await visit(browser, people[1]!)];
  if (!inOrder) {
    trips.reverse();
    people.reverse();
  }
  const first = claim(await browser.get(trips[0]!));
  const second = claim(await browser.get(trips[1]!));
  expect([first, second]).not.toContain("cancelled");
  expect(first).not.toBe(second);
  expect(await (await ask(site.browser(), first)).json()).toEqual({ status: "cancelled" });
  for (const [at, step] of [first, second].entries()) {
    expect(await (await ask(browser, step)).json()).toMatchObject({ status: "played" });
    expect(calls.at(-1)).toBe(people[at]);
    expect(await (await ask(browser, step)).json()).toEqual({ status: "cancelled" });
  }
});

test("a changed cookie cannot claim a trip and a late page cannot claim the library", async () => {
  const browser = site.browser();
  const person = newNumber();
  const back = await visit(browser, person);
  const [name, value] = [...browser.cookies][0]!;
  browser.cookies.set(name, value + "bad");
  expect(claim(await browser.get(back))).toBe("cancelled");
  browser.cookies.set(name, value);
  const step = claim(await browser.get(back));
  expect(step).toMatch(/^[a-f0-9]{48}$/);
  const time = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
  try {
    expect(await (await ask(browser, step)).json()).toEqual({ status: "cancelled" });
  } finally {
    time.mockRestore();
  }
  expect(calls).not.toContain(person);
});

test("a trip started on another instance of this site comes back here", async () => {
  const start = await other(HOME + path, { method: "POST", headers: { host: new URL(HOME).host, origin: HOME, "x-goodplay-steam": "start" } });
  const browser = site.browser();
  const [, name, value] = /^([^=]+)=([^;]*)/.exec(start.headers.get("set-cookie")!)!;
  browser.cookies.set(name!, value!);
  site.ways.visitor = { id: newNumber() };
  const back = site.ways.visit((await start.json()).login);
  const step = claim(await browser.get(back));
  expect(step).not.toBe("cancelled");
  expect(await (await ask(browser, step)).json()).toMatchObject({ status: "played" });
});

test("both Steam posts reject a different catalog before reading games", async () => {
  const browser = site.browser();
  const person = newNumber();
  const stale = (step: string) => browser.press(path, {}, { "x-goodplay-steam": step, "x-goodplay-catalog": ".old" });
  expect((await stale("start")).status).toBe(412);
  const step = claim(await browser.get(await visit(browser, person)));
  expect((await stale(step)).status).toBe(412);
  expect(calls).not.toContain(person);
});

test("the network making the calls has an hourly limit even when trips started elsewhere", async () => {
  const network = site.browser().network;
  const person = newNumber();
  for (let at = 0; at < 10; at++) {
    const browser = site.browser();
    const step = claim(await browser.get(await visit(browser, person)));
    const moved = site.browser(at === 9 ? undefined : network);
    for (const [k, v] of browser.cookies) moved.cookies.set(k, v);
    expect(await (await ask(moved, step)).json()).toMatchObject({ status: at === 8 ? "busy" : "played" });
  }
  expect(calls.filter((id) => id === person)).toHaveLength(9);
});

test("the next call clears all expired hourly counts after idle hours, leaving other files alone", async () => {
  const here = mkdtempSync(join(folder, "old-"));
  for (const name of ["1", "25", "52", "53", "notes", "9.bak", "101"]) writeFileSync(join(here, name), ".");
  expect(await takeLibraryCall(here, 100 * 3_600_000)).toBe(true);
  expect(readdirSync(here).sort()).toEqual(["100", "101", "53", "9.bak", "notes"]);
});

test("disconnecting Steam clears a synced library, keeps opinions and blocks an older device", async () => {
  const browser = await site.browser().comeByMail(newAddress());
  await browser.connect("steam", { id: newNumber() });
  const account = await browser.account();
  const at = Date.now();
  const changes = { forget: null, games: [{ id: 1, verdict: "fine", at, changed: at, base: 0 }], states: [], traits: [] };
  const question = { account, changes, since: 0, now: at, steam: { revision: 0, games: [[2, 60, at]] } };
  const save = () => browser.json("/account/list", question, { "x-goodplay-library": "1" });
  expect(await (await save()).json()).toMatchObject({ steam: { revision: 1, games: [[2, 60, at]] } });
  await browser.press("/account", { do: "disconnect", way: "steam" });
  question.steam.revision = 1;
  expect(await (await save()).json()).toMatchObject({ steam: { revision: 2, games: [] }, form: { games: [{ id: 1, verdict: "fine" }] } });
});

test("joining accounts above the Steam limit explains why and keeps both lists", async () => {
  const a = await site.browser().comeByMail(newAddress());
  const b = site.browser();
  const id = newNumber();
  await b.comeWith("steam", { id });
  const first = await a.account();
  const second = await b.account();
  await sql`insert into account_lists (account_id,steam_revision,steam_games)
    values (${first},1,(select jsonb_agg(jsonb_build_array(n,3,4)) from generate_series(3,50002) n)),
    (${second},1,'[[1,1,1]]')`;
  const back = await a.connect("steam", { id });
  expect(back).toContain("problem=full");
  expect(await (await a.get(back)).text()).toContain("Too many Steam games");
  expect(await sql`select jsonb_array_length(steam_games) as n from account_lists where account_id in (${first},${second}) order by n`).toEqual([{ n: 1 }, { n: 50000 }]);
});

test("only the first removal of a revision succeeds, even when both answers are empty", async () => {
  const b = await site.browser().comeByMail(newAddress());
  const account = await b.account();
  const removal = () => b.ask({ account, steam: { revision: 1, games: [] } });
  await b.ask({ account, steam: { revision: 0, games: [[1, 120, 10]] } });
  expect(await (await removal()).json()).toMatchObject({ steam: { revision: 2, games: [] } });
  expect((await (await removal()).json()).steam).toEqual({ revision: 2, games: [], problem: "changed" });
});

test("while imports are off no library is taken, and everything else in the same question is", async () => {
  const b = await site.browser().comeByMail(newAddress());
  const account = await b.account();
  await b.ask({ account, steam: { revision: 0, games: [[1, 25, 30]] } });
  const at = Date.now();
  const changes = { forget: null, states: [], traits: [], games: [{ id: 2, verdict: "loved" as const, opinion: "loved" as const, at, changed: at, base: 0 }] };
  vi.stubEnv("STEAM_WEB_API_KEY", "");
  try {
    for (const merge of [undefined, true] as const) {
      const answer = await b.ask({ account, ...(!merge && { changes }), steam: { revision: 1, games: [[2, 25, 30]], ...(merge && { merge }) } });
      expect(answer.status).toBe(200);
      expect((await answer.json()).steam).toEqual({ revision: 1, games: [[1, 25, 30]], problem: "off" });
    }
    expect((await (await b.ask({ steam: { revision: 0 } })).json())).toMatchObject({ form: { games: [{ id: 2, verdict: "loved" }] }, steam: { games: [[1, 25, 30]] } });
    expect((await (await b.ask({ account, steam: { revision: 1, games: [] } })).json()).steam).toEqual({ revision: 2, games: [] });
  } finally {
    vi.stubEnv("STEAM_WEB_API_KEY", key);
  }
});

test("an unknown game or an add-on is left out, and a malformed library is refused as a whole", async () => {
  const b = await site.browser().comeByMail(newAddress());
  const account = await b.account();
  const upload = (games: unknown) => b.ask({ account, steam: { revision: 0, games } } as never);
  for (const games of [[[1, 25, 30], [1, 25, 30]], [[1, 25, 30], [2, 0, 30]], [[1, 25, 30], ["2", 20, 30]]]) expect((await upload(games)).status).toBe(400);
  expect(await sql`select from account_lists where account_id = ${account} and steam_revision > 0`).toHaveLength(0);
  const saved = await upload([[1, 25, 30], [999999999, 20, 10], [4, 10, 10]]);
  expect((await saved.json()).steam).toEqual({ revision: 1, games: [[1, 25, 30]] });
});

test("the full library fits in one list sync, only with the library header", async () => {
  const browser = await site.browser().comeByMail(newAddress());
  const account = await browser.account();
  const now = Date.now();
  const changes = { forget: null, games: [], states: [], traits: [] };
  await sql`insert into games (id, igdb_id, name, slug, type_id, imported_at) overriding system value
    select n, n, 'Game ' || n, 'game-' || n, 0, now() from generate_series(100001,150000) n`;
  await sql`insert into catalog (game_id,name,sort_name,slug,type_id,release_precision,genre_ids,theme_ids,platform_ids,erotic,popularity,score_state,critic_votes,player_votes)
    select n, 'Game', 'game', 'game-' || n, 0, 'unknown', '{}', '{}', '{}', false, 0, 'none', 0, 0 from generate_series(100001,150000) n`;
  await sql`insert into external_ids (game_id,source,external_id,decision,decided_by,reason,decided_at)
    select n,'steam',n::text,'verified','rule','Made up',now() from generate_series(100001,150000) n`;
  const games = Array.from({ length: 50_000 }, (_, i) => [100001 + i, i + 1, now]);
  const question = { account, changes, since: 0, now, steam: { revision: 0, games } };
  expect((await browser.json("/account/list", question)).status).toBe(400);
  const saved = await browser.json("/account/list", question, { "x-goodplay-library": "1" });
  expect(saved.status).toBe(200);
  const { steam } = await saved.json();
  expect(steam.games).toHaveLength(50_000);
  expect(steam.games[0]).toEqual([150_000, 50_000, now]);
  expect(steam.games.at(-1)).toEqual([100001, 1, now]);
  const read = await browser.json("/account/list", { ...question, steam: { revision: 1 } });
  expect(await read.json()).not.toHaveProperty("steam");
});

test("the router counts streamed bytes before either Steam step, and before list sync", async () => {
  const browser = site.browser();
  const step = claim(await browser.get(await visit(browser, newNumber())));
  const before = calls.length;
  for (const value of ["start", step]) {
    const response = await browser.send(path, { method: "POST", headers: { origin: HOME, "x-goodplay-steam": value }, body: "x" });
    expect(response.status).toBe(400);
  }
  expect(calls).toHaveLength(before);
  expect(await (await ask(browser, step)).json()).toMatchObject({ status: "played" });
  for (const [marker, bytes] of [["0", 200_001], ["1", 2_500_001]] as const) {
    const response = await browser.send("/account/list", { method: "POST", headers: { origin: HOME, "x-goodplay-library": marker }, body: "x".repeat(bytes) });
    expect(response.status).toBe(400);
  }
});
