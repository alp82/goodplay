import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { madeUpDatabase } from "./support/database.ts";
import { HOME, newAddress, newNumber, openSite, type Site, tokenIn } from "./support/accounts.ts";

const sql = await madeUpDatabase();
let site: Site;
beforeAll(async () => {
  process.env.GOODPLAY_SHARE = await mkdtemp(join(tmpdir(), "german-share-"));
  site = await openSite(sql, { inGerman: true });
}, 90_000);
afterAll(() => rm(process.env.GOODPLAY_SHARE!, { recursive: true, force: true }));

const mailTo = (address: string) => vi.waitUntil(() => site.box.mails.findLast(({ to }) => to === address), { timeout: 5_000, interval: 5 });

test("a mail speaks the language of the page that asked for it, and leads back there", async () => {
  const [german, english] = [newAddress(), newAddress()];
  const browser = site.browser();
  expect((await browser.press("/de/sign-in", { email: german, do: "link" })).status).toBe(200);
  expect((await site.browser().press("/sign-in", { email: english, do: "link" })).status).toBe(200);
  const [de, en] = [await mailTo(german), await mailTo(english)];
  expect(de.text).toContain("Willkommen bei GoodPlay");
  expect(de.text).toContain(`${HOME}/de/sign-in/mail#`);
  expect(en.text).toContain("Welcome to GoodPlay");
  expect(en.text).toContain(`${HOME}/sign-in/mail#`);
  const opened = await browser.press("/de/sign-in/mail", { token: tokenIn(de.text) });
  expect(opened.headers.get("location")).toBe("/de/for-you");
  // One account for both languages.
  expect(await browser.account()).not.toBeNull();
  expect((await browser.get("/de/account")).status).toBe(200);
  expect((await browser.get("/account")).status).toBe(200);
});

test.each(["google", "discord", "steam"] as const)("%s sends somebody back to the German page that they came from", async (way) => {
  const person = { id: newNumber(), email: newAddress() };
  const browser = site.browser();
  // Each of them knows one address of ours, and that one is English.
  const back = await browser.goTo(way, person, { page: "/de/sign-in?to=%2Fgame%2F1-ashfall-keep" });
  expect(new URL(back).pathname).toBe(`/sign-in/callback/${way}`);
  expect((await browser.get(back)).headers.get("location")).toBe("/de/game/1-ashfall-keep");
  expect(await browser.account()).not.toBeNull();
  const refused = await site.browser().comeWith(way, null, { page: "/de/sign-in" });
  expect(refused).toMatch(/^\/de\/sign-in\?/);
});

test("a letter about a new way in has the language of the page that added it", async () => {
  const address = newAddress();
  const browser = await site.browser().comeByMail(address);
  const known = site.box.mails.length;
  await browser.comeWith("steam", { id: newNumber(), email: "" }, { page: "/de/account", fields: { account: (await browser.account())!, do: "connect", way: "steam" } });
  const letter = await vi.waitUntil(() => site.box.mails.slice(known).find(({ to }) => to === address), { timeout: 5_000, interval: 5 });
  expect(letter.text).toMatch(/Steam/);
  expect(letter.text).toMatch(/dein|Konto/);
  expect(letter.text).not.toMatch(/\byour\b/);
});

test("a page to share names a picture of its own language", async () => {
  vi.stubEnv("GOODPLAY_URL", "https://goodplay.example");
  const pictureOf = async (path: string) => /property="og:image" content="https:\/\/goodplay\.example([^"]*)"/.exec(await (await site.browser().get(path)).text())![1]!;
  const [german, english] = [await pictureOf("/de/top-games?words=twists"), await pictureOf("/top-games?words=twists")];
  expect(german).toMatch(/^\/de\/share\//);
  expect(english).toMatch(/^\/share\//);
  const drawn = async (path: string) => {
    const response = await site.browser().get(path);
    expect([path, response.status, response.headers.get("content-type")]).toEqual([path, 200, "image/jpeg"]);
    return Buffer.from(await response.arrayBuffer());
  };
  // One process draws both, one after the other. This list has veils on it, so no cover has to be there.
  const [en, de] = [await drawn(english), await drawn(german)];
  expect(de.equals(en)).toBe(false);
  // Each is stored only after it was sent, and the folder can't go before that.
  await vi.waitUntil(async () => (await readdir(process.env.GOODPLAY_SHARE!)).filter((name) => !name.startsWith(".")).length === 2, { timeout: 5_000, interval: 5 });
  vi.unstubAllEnvs();
});

test.each(["success", "refused", "cancelled", "expired"])("Steam import returns to the German page once (%s)", async (outcome) => {
  vi.stubEnv("STEAM_WEB_API_KEY", "made-up");
  try {
    const browser = site.browser();
    const start = await browser.press("/de/steam-games", {}, { "x-goodplay-steam": "start" });
    site.ways.visitor = outcome === "cancelled" ? null : { id: newNumber() };
    const back = new URL(site.ways.visit((await start.json()).login));
    expect(back.pathname).toBe("/de/steam-games");
    if (outcome === "refused") back.searchParams.set("openid.sig", "refused");
    const time = outcome === "expired" ? vi.spyOn(Date, "now").mockReturnValue(Date.now() + 301_000) : null;
    const response = await browser.get(back.href).finally(() => time?.mockRestore());
    expect(response.status).toBe(303);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const target = new URL(response.headers.get("location")!, HOME);
    expect(target.origin).toBe(HOME);
    expect(target.pathname).toBe("/de/for-you");
    const result = target.searchParams.get("steam");
    const expected = outcome === "success" ? back.searchParams.get("state") : "cancelled";
    expect(!!result && result === expected).toBe(true);
  } finally {
    vi.unstubAllEnvs();
  }
});

test("German password sign-in returns to the connected app after signing out", async () => {
  const browser = site.browser();
  const signIn = (await browser.get("/de/connect")).headers.get("location");
  expect(signIn).toBe("/de/sign-in?to=%2Fconnect");
  const email = newAddress();
  const fields = { do: "password", password: "a made-up password" };
  const token = await browser.tokenFor(email, fields, "/de/sign-up");
  await browser.press("/de/sign-in/mail", { token });
  expect((await browser.get(signIn!)).headers.get("location")).toBe("/de/connect");
  expect((await browser.get("/de/sign-in?to=%2F%2Felsewhere.example")).headers.get("location")).toBe("/de/for-you");
  expect((await browser.json("/de/account/leave", { do: "out", account: await browser.account() })).status).toBe(204);
  expect((await browser.get("/de/account")).headers.get("location")).toBe("/de/sign-in?to=%2Faccount");
  expect((await browser.press(signIn!, { email, ...fields })).headers.get("location")).toBe("/de/connect");
  expect((await browser.get("/de/connect")).status).toBe(200);
});

test.each(["google", "discord", "steam"] as const)("connecting %s returns to the German account", async (way) => {
  const email = newAddress();
  const browser = await site.browser().comeByMail(email);
  const fields = { account: (await browser.account())!, do: "connect", way };
  const end = await browser.comeWith(way, { id: newNumber(), email, isConfirmed: true }, { page: "/de/account", fields });
  expect(end).toBe("/de/account");
});

test.each(["google", "discord", "steam"] as const)("%s preserves the list sharing return address through sign-up and cancellation", async (way) => {
  const to = "/lists?share=" + crypto.randomUUID();
  const page = "/de/sign-up?" + new URLSearchParams({ to });
  const cancelled = await site.browser().comeWith(way, null, { page });
  expect(new URL(cancelled, HOME).searchParams.get("to")).toBe(to);
  const back = await site.browser().comeWith(way, { id: newNumber(), email: newAddress() }, { page });
  expect(back).toBe("/de" + to);
});
