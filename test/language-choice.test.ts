import { request as ask, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ServerBuild } from "react-router";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import routes from "../app/routes.ts";
import { serveSite } from "../app/serve.ts";
import { likedBest } from "../app/language-choice.ts";

/** Two sites whose every address says only its language. What is asked here is where the server sends somebody before that. */
const says = (word: string, basename: string) => ({
  basename,
  routes: { all: { id: "all", path: "*", module: { loader: () => new Response(word), action: () => new Response(word) } }, start: { id: "start", index: true, module: { loader: () => new Response(word) } } },
  entry: { module: {} }, assets: { routes: {}, entry: {} }, routeDiscovery: { mode: "initial", manifestPath: "/none" }, future: {},
  ssr: true, prerender: [], isSpaMode: false, publicPath: "/", assetsBuildDirectory: "none",
}) as unknown as ServerBuild;

let server: Server;
let secure: Server;
const listening = async (home: string | null) => {
  const one = serveSite({ en: says("English", "/"), de: says("Deutsch", "/de") }, { assets: "nothing-here", home, log: () => {} }).listen(0, "127.0.0.1");
  await new Promise((resolve) => one.once("listening", resolve));
  return one;
};
beforeAll(async () => {
  [server, secure] = await Promise.all([listening(null), listening("https://goodplay.example")]);
});
afterAll(() => {
  server.close();
  secure.close();
});

interface Said { method?: string; from?: Server; [header: string]: string | Server | undefined }
interface Answer { status: number; to: string | undefined; vary: string; cache: string | undefined; cookies: string[]; body: string }
/** As a browser opens an address: without a script, which would add headers of its own. */
const open = (path: string, { method = "GET", from = server, ...headers }: Said = {}): Promise<Answer> => new Promise((resolve, reject) => {
  const sent = ask({ port: (from.address() as AddressInfo).port, path, method, headers: { accept: "text/html,application/xhtml+xml,*/*;q=0.8", ...headers, ...(method === "POST" && { "content-length": "0" }) } as Record<string, string> }, (response) => {
    let body = "";
    response.on("data", (part) => (body += part));
    response.on("end", () => resolve({ status: response.statusCode ?? 0, to: response.headers.location, vary: response.headers.vary ?? "", cache: response.headers["cache-control"], cookies: response.headers["set-cookie"] ?? [], body }));
  });
  sent.once("error", reject);
  sent.end();
});
const GERMAN = { "accept-language": "de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7" };
const ENGLISH = { "accept-language": "en-US,en;q=0.9,de;q=0.8" };
const chose = (language: string) => ({ cookie: `goodplay.session_token=x; goodplay.language=${language}; other=1` });

test.each([
  ["de", "de"], ["de-AT,de;q=0.9", "de"], ["en-GB,de;q=0.9", "en"], ["en;q=0.4,de;q=0.6", "de"], ["fr,de;q=0.7,en;q=0.5", "de"], ["fr-CH, fr;q=0.9, en;q=0.8, de;q=0.7", "en"],
  ["DE;Q=0.8", "de"], ["de;q=0,en", "en"], ["de;q=0", undefined], ["de;q=2,en;q=0.1", "en"], ["de;q=wrong", undefined], ["*", undefined], ["fr", undefined], ["", undefined], [undefined, undefined], ["den,deutsch", undefined], [";;,,q=1", undefined],
])("of %s the browser likes %s best", (accepted, best) => expect(likedBest(accepted)).toBe(best));

describe("the first visit", () => {
  test("opens the same page in German for a German browser, with all that was chosen, and nobody keeps that", async () => {
    for (const [path, to] of [["/", "/de"], ["/?critics", "/de?critics"], ["/games?q=zelda%20%26&sort=newest", "/de/games?q=zelda%20%26&sort=newest"], ["/feel/calm/farming", "/de/feel/calm/farming"], ["/game/1-ashfall-keep?a=b?c", "/de/game/1-ashfall-keep?a=b?c"], ["/sign-in?to=%2Fgames", "/de/sign-in?to=%2Fgames"]]) {
      const answer = await open(path!, GERMAN);
      expect(answer, path).toMatchObject({ status: 302, to, cache: "no-store", cookies: [] });
      expect(answer.vary).toMatch(/Cookie, Accept-Language/);
      // It ends there.
      expect(await open(to!, GERMAN)).toMatchObject({ status: 200, body: "Deutsch" });
    }
    expect(await open("/games", { ...GERMAN, method: "HEAD" })).toMatchObject({ status: 302, to: "/de/games" });
  });

  test("stays in English for an English browser, for one that knows neither, and for whoever says nothing, such as a search engine", async () => {
    for (const headers of [ENGLISH, { "accept-language": "fr" }, {}]) {
      const answer = await open("/games?q=zelda", headers);
      expect(answer).toMatchObject({ status: 200, body: "English", cookies: [] });
      expect(answer.vary).toMatch(/Cookie, Accept-Language/);
    }
  });

  test("keeps the language that an address names", async () => {
    for (const path of ["/de", "/de/games?q=zelda"]) expect(await open(path, ENGLISH)).toMatchObject({ status: 200, body: "Deutsch", cookies: [] });
  });

  test("holds for what a page asks for by itself too, and that of the German start page is /de.data", async () => {
    const asked = { accept: "*/*", "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty" };
    for (const path of ["/de.data?_routes=start", "/de.data?critics=&_routes=start", "/de/_.data?_routes=start", "/de/games.data"]) expect((await open(path, { ...ENGLISH, ...asked })).body, path).toContain("Deutsch");
    for (const path of ["/_.data?_routes=start", "/games.data", "/de-luxe.data"]) expect((await open(path, { ...GERMAN, ...asked })).body, path).toContain("English");
  });
});

describe("what somebody chose", () => {
  test("wins over the browser, in both directions, and no address is turned back", async () => {
    expect(await open("/games", { ...GERMAN, ...chose("en") })).toMatchObject({ status: 200, body: "English" });
    expect(await open("/games?age=12", { ...ENGLISH, ...chose("de") })).toMatchObject({ status: 302, to: "/de/games?age=12" });
    expect(await open("/games", chose("de"))).toMatchObject({ status: 302, to: "/de/games" });
    expect(await open("/de/games", { ...GERMAN, ...chose("en") })).toMatchObject({ status: 200, body: "Deutsch" });
    // What nobody can have chosen says nothing.
    expect(await open("/games", { ...GERMAN, ...chose("fr") })).toMatchObject({ status: 302, to: "/de/games" });
  });

  test("is noted without a script too, when the switcher leads from one language to the other", async () => {
    const host = `localhost:${(server.address() as AddressInfo).port}`;
    const [english, german] = [{ referer: `http://${host}/games` }, { referer: `http://${host}/de/games` }];
    expect(await open("/games", { ...GERMAN, ...german })).toMatchObject({ status: 200, body: "English", cookies: ["goodplay.language=en; Path=/; Max-Age=31536000; SameSite=Lax"] });
    expect((await open("/de/games", { ...ENGLISH, ...english, "sec-fetch-site": "same-origin" })).cookies).toEqual(["goodplay.language=de; Path=/; Max-Age=31536000; SameSite=Lax"]);
    // Any other way through the site chooses nothing, and neither does another site.
    expect((await open("/de/top-games", german)).cookies).toEqual([]);
    expect((await open("/de/games", { referer: "https://other.example/games" })).cookies).toEqual([]);
    expect((await open("/de/games", { ...english, "sec-fetch-site": "cross-site" })).cookies).toEqual([]);
  });

  test("is sent over https only where the site has it", async () => {
    const [cookie] = (await open("/de/games", { from: secure, host: "goodplay.example", referer: "https://goodplay.example/games", "sec-fetch-site": "same-origin" })).cookies;
    expect(cookie).toMatch(/; Secure$/);
  });

  test("holds inside of the site also for a browser that keeps no cookies", async () => {
    expect(await open("/top-games", { ...GERMAN, "sec-fetch-site": "same-origin" })).toMatchObject({ status: 200, body: "English" });
    expect(await open("/top-games", { ...GERMAN, "sec-fetch-site": "cross-site", referer: "https://other.example/" })).toMatchObject({ status: 302 });
  });
});

describe("nothing else is sent to another language", () => {
  test("neither on the way back from Steam or from signing in, and what comes after it", async () => {
    const back = { "sec-fetch-site": "cross-site", referer: "https://steamcommunity.com/" };
    const trips = ["/steam-games?state=abc&openid.mode=id_res", "/sign-in/callback/google?code=abc&state=def", "/sign-in/callback/steam?state=def&openid.mode=id_res", "/for-you?steam=done", "/account?problem=full", "/sign-in?problem=failed&way=google"];
    for (const path of trips) for (const root of ["", "/de"]) for (const reader of [GERMAN, ENGLISH, { ...ENGLISH, ...chose("de") }, { ...GERMAN, ...chose("en") }]) {
      expect(await open(root + path, { ...back, ...reader }), root + path).toMatchObject({ status: 200, to: undefined, cookies: [] });
    }
    // Without anything in its address, the page goes by what somebody chose before they left.
    expect(await open("/games", { ...back, ...GERMAN, ...chose("en") })).toMatchObject({ status: 200, body: "English" });
    expect(await open("/de/games", { ...back, ...ENGLISH })).toMatchObject({ status: 200, body: "Deutsch" });
  });

  const named = (path: string) => `/${path.replace("*", "map").replace(/:game\b/, "1-ashfall-keep").replace(/\/:\w+\?/g, "").replace(/:\w+/g, "now")}`;
  const kinds = routes.map(({ path = "", file, id }) => ({ path: named(path), isPage: file.endsWith(".tsx") && !/open-mail|nowhere/.test(file), id }));

  test.each(kinds.filter(({ isPage }) => !isPage))("$path", async ({ path }) => {
    expect((await open(path, GERMAN)).to).toBeUndefined();
    expect((await open(path, chose("de"))).to).toBeUndefined();
  });

  test.each(kinds.filter(({ isPage }) => isPage))("but $path is a page, and is", async ({ path }) => {
    expect(await open(path, GERMAN)).toMatchObject({ status: 302 });
    // What a page asks for itself, a form that is sent, a part of another page, and a picture.
    expect((await open(`${path === "/" ? "/_root" : path}.data`, { ...GERMAN, accept: "*/*" })).to).toBeUndefined();
    expect((await open(path, { ...GERMAN, accept: "*/*", "sec-fetch-dest": "empty" })).to).toBeUndefined();
    expect((await open(path, { ...GERMAN, method: "POST" })).to).toBeUndefined();
    expect((await open(path, { ...GERMAN, "sec-fetch-dest": "iframe" })).to).toBeUndefined();
  });

  test.each(["/sign-in/mail", "/sign-in?forgot", "/account?mail", "/sign-in?problem=denied&way=google", "/for-you?steam=done", "/robots.txt", "/sitemap.xml", "/assets/none.js", "/share.png", "/pictures/cover_big/a.jpg", "//games", "/games/../../x"])("%s", async (path) => {
    expect((await open(path, GERMAN)).to).toBeUndefined();
  });
});
