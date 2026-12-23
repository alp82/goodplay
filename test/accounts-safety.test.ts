import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { serveSite } from "../app/serve.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { HOME, newAddress, newNumber, openSite, type Site, tokenIn } from "./support/accounts.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
let site: Site;
beforeAll(async () => {
  await loadMadeUpCatalog(sql);
  site = await openSite(sql);
}, 60_000);
afterEach(() => vi.restoreAllMocks());

const PASSWORD = "a long and good password";
const loved = (id: number, at = Date.now()) => ({ forget: null, games: [{ id, verdict: "loved" as const, at, changed: at, base: 0 }], traits: [] });

describe("nobody finds out who has an account", () => {
  /** What two people see who do the same, one with an address that is known here and one with an address that isn't. */
  async function both(page: string, fields: Record<string, string>) {
    const [known, unknown] = [newAddress("same-length"), newAddress("same-length")];
    const owner = site.browser();
    await owner.open(await owner.tokenFor(known, { do: "password", password: PASSWORD }, "/sign-up"));
    const seen = await Promise.all([known, unknown].map(async (email) => {
      const answer = await site.browser().press(page, { ...fields, email });
      const cookies = answer.headers.getSetCookie().map((cookie) => cookie.replace(/=[^;]*/, ""));
      return { status: answer.status, cookies, text: (await answer.text()).replaceAll(email, "THEM") };
    }));
    return seen as [(typeof seen)[0], (typeof seen)[0]];
  }

  test.each([
    ["a link", "/sign-in", { do: "link" }],
    ["a link on the page for new ones", "/sign-up", { do: "link" }],
    ["a new password", "/sign-in", { do: "forgot" }],
    ["a wrong password", "/sign-in", { do: "password", password: "a wrong password" }],
    ["signing up with a password", "/sign-up", { do: "password", password: "a wrong password" }],
  ])("by the answer to %s", async (_, page, fields) => {
    const [known, unknown] = await both(page, fields);
    expect(unknown).toEqual(known);
    expect(known.status).toBe(200);
  });

  test("by how long the answer takes", async () => {
    const known = newAddress();
    const owner = site.browser();
    await owner.open(await owner.tokenFor(known, { do: "password", password: PASSWORD }, "/sign-up"));
    const google = newAddress();
    await site.browser().comeWith("google", { id: newNumber(), email: google, isConfirmed: true });
    const time = async (email: string, fields: Record<string, string>) => {
      const started = performance.now();
      await site.browser().press("/sign-in", { ...fields, email });
      return performance.now() - started;
    };
    const middle = (times: number[]) => times.toSorted((a, b) => a - b)[times.length >> 1]!;
    for (const fields of [{ do: "password", password: "a wrong password" }, { do: "link" }] as Record<string, string>[]) {
      const times: Record<"known" | "google" | "unknown", number[]> = { known: [], google: [], unknown: [] };
      for (let round = 0; round < 9; round++) {
        await sql`truncate account_tries`;
        times.known.push(await time(known, fields));
        times.google.push(await time(google, fields));
        times.unknown.push(await time(newAddress(), fields));
      }
      const [a, b, c] = [middle(times.known), middle(times.google), middle(times.unknown)];
      // Hashing a password takes far longer than everything else, so leaving it out for somebody would show at once.
      expect(Math.min(a, b, c) / Math.max(a, b, c)).toBeGreaterThan(0.5);
    }
  });
});

describe("limits", () => {
  const TOO_OFTEN = "That was a lot of tries";

  test("on mails to one address, from wherever, known or not", async () => {
    const known = newAddress();
    await site.browser().comeByMail(known);
    for (const [email, before] of [[known, 1], [newAddress(), 0]] as const) {
      for (let count: number = before; count < 4; count++) expect(await (await site.browser().press("/sign-in", { do: "link", email })).text()).toContain("Check your mail");
      const answer = await (await site.browser().press("/sign-in", { do: "forgot", email })).text();
      expect(answer).toContain(TOO_OFTEN);
      await site.box.newest(email, 4);
      expect(site.box.mails.filter(({ to }) => to === email)).toHaveLength(4);
    }
  });

  test("on mails from one network", async () => {
    const network = "198.51.100.7";
    for (let count = 0; count < 20; count++) expect(await (await site.browser(network).press("/sign-in", { do: "link", email: newAddress() })).text()).toContain("Check your mail");
    expect(await (await site.browser(network).press("/sign-in", { do: "link", email: newAddress() })).text()).toContain(TOO_OFTEN);
  });

  test("on passwords for one address, known or not, also when the right one comes at last", async () => {
    const known = newAddress();
    const owner = site.browser();
    await owner.open(await owner.tokenFor(known, { do: "password", password: PASSWORD }, "/sign-up"));
    await sql`truncate account_tries`;
    for (const email of [known, newAddress()]) {
      const tries = await Promise.all(Array.from({ length: 10 }, () => site.browser().press("/sign-in", { do: "password", email, password: "a wrong password" })));
      for (const answer of tries) expect(await answer.text()).toContain("don’t go together");
      expect(await (await site.browser().press("/sign-in", { do: "password", email, password: PASSWORD })).text()).toContain(TOO_OFTEN);
    }
    // They aren't locked out: the link by mail still works.
    const other = site.browser();
    expect((await other.open(await other.tokenFor(known))).status).toBe(302);
  });

  test("on passwords, links and visits elsewhere from one network", async () => {
    const network = "198.51.100.8";
    const until = async (most: number, one: () => Promise<Response>) => {
      for (let count = 0; count < most; count += 10) await Promise.all(Array.from({ length: 10 }, one));
      return (await one()).text();
    };
    expect(await until(40, () => site.browser(network).press("/sign-in", { do: "password", email: newAddress(), password: "a wrong password" }))).toContain(TOO_OFTEN);
    expect(await until(60, () => site.browser(network).open("A".repeat(43)))).toContain(TOO_OFTEN);
    expect(await until(60, () => site.browser(network).press("/sign-in", { do: "steam" }))).toContain(TOO_OFTEN);
  }, 40_000);

  test("keep no address and no network", async () => {
    const [email, browser] = [newAddress(), site.browser("198.51.100.99")];
    await browser.press("/sign-in", { do: "password", email, password: "a wrong password" });
    const [{ all }] = await sql<[{ all: string }]>`select string_agg(t::text, ' ') as all from account_tries t`;
    expect(all).not.toMatch(/example\.com|198\.51|@/);
  });
});

describe("a way into an account that somebody else has added", () => {
  test("is told to its owner", async () => {
    const email = newAddress();
    const browser = await site.browser().comeByMail(email);
    await browser.connect("steam", { id: newNumber() });
    expect((await site.box.newest(email, 2)).subject).toBe("Steam was connected");
    await browser.connect("google", { id: newNumber(), email: newAddress(), isConfirmed: true });
    expect((await site.box.newest(email, 3)).subject).toBe("Google was connected");
    // Also when it comes with an account of its own.
    const discord = { id: newNumber() };
    await site.browser().comeWith("discord", discord);
    await browser.connect("discord", discord);
    expect((await site.box.newest(email, 4)).subject).toBe("Discord was connected");
  });
});

describe("another site", () => {
  test("can't act for somebody", async () => {
    const browser = await site.browser().comeByMail(newAddress());
    const id = (await browser.account())!;
    const elsewhere: Record<string, string>[] = [{ origin: "https://elsewhere.example" }, { origin: "null" }, { origin: "http://localhost:15471" }, { origin: HOME, "sec-fetch-site": "cross-site" }];
    for (const headers of elsewhere) {
      for (const fields of [{ do: "elsewhere" }, { do: "connect", way: "steam" }, { do: "password" }] as Record<string, string>[]) expect((await browser.press("/account", fields, headers)).status).toBeGreaterThanOrEqual(400);
      expect((await browser.press("/sign-in", { do: "link", email: newAddress() }, headers)).status).toBeGreaterThanOrEqual(400);
      expect((await browser.press("/sign-in/mail", { token: "A".repeat(43) }, headers)).status).toBeGreaterThanOrEqual(400);
      expect((await browser.json("/account/leave", { do: "delete" }, headers)).status).toBe(403);
      expect((await browser.json("/account/list", { account: null, since: 0, changes: loved(1), now: 1 }, headers)).status).toBe(403);
    }
    // Without the header nobody knows where it comes from.
    expect((await browser.send("/account/leave", { method: "POST", body: JSON.stringify({ do: "delete" }) })).status).toBe(403);
    expect(await browser.account()).toBe(id);
    expect(await sql`select from account_verdicts where account_id = ${id}`).toHaveLength(0);
  });

  test("can't sign somebody in to an account of its own", async () => {
    // The stranger goes to Google, Discord or Steam and sends somebody else the address that they would come back to.
    for (const way of ["google", "discord", "steam"] as const) {
      const [stranger, victim] = [site.browser(), site.browser()];
      const left = await stranger.press("/sign-in", { do: way });
      site.ways.visitor = { id: newNumber(), email: newAddress(), isConfirmed: true };
      const back = site.ways.visit(left.headers.get("location")!);
      const answer = await victim.get(back);
      expect(answer.headers.get("location")).toContain("problem=failed");
      expect(await victim.account()).toBeNull();
    }
  });

  test("can't use an answer of Steam a second time, not even in the same moment", async () => {
    for (let round = 0; round < 5; round++) {
      const [browser, person] = [site.browser(), { id: newNumber() }];
      const left = await browser.press("/sign-in", { do: "steam" });
      site.ways.visitor = person;
      const [back, cookie] = [site.ways.visit(left.headers.get("location")!), [...browser.cookies].map(([name, value]) => `${name}=${value}`).join("; ")];
      const answers = await Promise.all([1, 2, 3].map(() => site.browser().send(back, { headers: { cookie } })));
      expect(answers.filter((answer) => answer.headers.getSetCookie().some((one) => /session_token=[^;]/.test(one)))).toHaveLength(1);
      expect(await sql`select from account_ways where their_id = ${person.id}`).toHaveLength(1);
    }
  });

  test("can't use the number of an answer again, even when Steam confirms it", async () => {
    site.ways.nonce = `${new Date().toISOString().slice(0, 19)}Zused-once`;
    try {
      const [one, two] = [site.browser(), site.browser()];
      await one.comeWith("steam", { id: newNumber() });
      expect(await one.account()).not.toBeNull();
      expect(await two.comeWith("steam", { id: newNumber() })).toContain("problem=failed");
      expect(await two.account()).toBeNull();
    } finally {
      site.ways.nonce = null;
    }
  });

  test.each([
    "https://elsewhere.example", "//elsewhere.example", "/\\elsewhere.example", "\\\\elsewhere.example", "/\t/elsewhere.example", "/%09/elsewhere.example/..//x", "javascript:alert(1)", "http:elsewhere.example", "/..//elsewhere.example", "/.//elsewhere.example",
  ])("is never where somebody ends up after signing in (%s)", async (to) => {
    const email = newAddress();
    for (const go of [
      async (page: string) => site.browser().comeWith("google", { id: newNumber(), email: newAddress(), isConfirmed: true }, { page }),
      async (page: string) => site.browser().comeWith("steam", { id: newNumber() }, { page }),
      async (page: string) => {
        const browser = site.browser();
        return (await browser.open(await browser.tokenFor(email, { do: "link" }, page))).headers.get("location")!;
      },
    ]) {
      const end = new URL(await go(`/sign-in?${new URLSearchParams({ to })}`), HOME);
      expect(end.origin).toBe(HOME);
      expect(end.pathname).not.toMatch(/^\/[/\\]/);
    }
  });
});

describe("a public site", () => {
  test("works behind a proxy that ends the encryption, from asking for a link to signing out", async () => {
    const world = globalThis as { goodplayAccounts?: unknown };
    const [before, home] = [world.goodplayAccounts, "https://goodplay.example"];
    Object.assign(process.env, { GOODPLAY_URL: home });
    delete world.goodplayAccounts;
    const server = serveSite(site.build, { assets: "nothing-here", home, log: () => {} }).listen(0, "127.0.0.1");
    try {
      await new Promise((resolve) => server.once("listening", resolve));
      const cookies = new Map<string, string>();
      /** What the proxy passes on: the page came over https, and this request says http. */
      const send = async (path: string, fields: Record<string, string>, from = home) => {
        const answer = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
          method: "POST", redirect: "manual", body: new URLSearchParams(fields), headers: { origin: from, cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") },
        });
        for (const cookie of answer.headers.getSetCookie()) cookies.set(cookie.slice(0, cookie.indexOf("=")), cookie.slice(cookie.indexOf("=") + 1, cookie.indexOf(";")));
        return answer;
      };
      const email = newAddress();
      expect(await (await send("/sign-in", { do: "link", email })).text()).toContain("Check your mail");
      const { text } = await site.box.newest(email);
      expect(text).toContain(`${home}/sign-in/mail#`);
      expect((await send("/sign-in/mail", { token: tokenIn(text) })).headers.get("location")).toBe("/for-you");
      expect([...cookies.keys()]).toContain("__Secure-goodplay.session_token");
      expect(new URL((await send("/sign-in", { do: "google" })).headers.get("location")!).searchParams.get("redirect_uri")).toBe(`${home}/sign-in/callback/google`);
      for (const elsewhere of ["https://elsewhere.example", "http://goodplay.example"]) expect((await send("/sign-in", { do: "link", email }, elsewhere)).status).toBeGreaterThanOrEqual(400);
    } finally {
      server.close();
      process.env.GOODPLAY_URL = "";
      world.goodplayAccounts = before;
    }
  });
});

describe("cookies", () => {
  test("can't be read by a script, and aren't sent along by another site", async () => {
    const [browser, email] = [site.browser(), newAddress()];
    const asked = await browser.press("/sign-in", { do: "link", email });
    const opened = await browser.open(tokenIn((await site.box.newest(email)).text));
    const left = await browser.press("/account", { do: "connect", way: "google" });
    const cookies = [asked, opened, left].flatMap((answer) => answer.headers.getSetCookie());
    expect(cookies.map((cookie) => cookie.split("=")[0])).toEqual(expect.arrayContaining(["goodplay.asked", "goodplay.session_token"]));
    for (const cookie of cookies) {
      expect(cookie).toMatch(/; HttpOnly/i);
      expect(cookie).toMatch(/; SameSite=Lax/i);
      // On this computer there is no https.
      expect(cookie).not.toMatch(/; Secure/i);
    }
  });

  test("of somebody who isn't signed in are none", async () => {
    for (const path of ["/", "/for-you", "/sign-in", "/sign-up"]) expect((await site.browser().get(path)).headers.getSetCookie()).toEqual([]);
  });

  test("that somebody has made up open nothing", async () => {
    const browser = await site.browser().comeByMail(newAddress());
    const [name, value] = [...browser.cookies].find(([key]) => key.includes("session"))!;
    const stranger = site.browser();
    for (const forged of [value.replace(/.$/, "x"), value.split(".")[0]!, encodeURIComponent("made-up.made-up")]) {
      stranger.cookies.set(name, forged);
      expect(await stranger.account()).toBeNull();
    }
  });
});

describe("the server of the finished site", () => {
  const said: string[] = [];
  let [server, address]: [Server | null, string] = [null, ""];
  beforeAll(async () => {
    server = serveSite(site.build, { assets: "nothing-here", home: "https://goodplay.example", log: (line) => said.push(line) }).listen(0, "127.0.0.1");
    await new Promise((resolve) => server!.once("listening", resolve));
    address = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server?.close());

  test("writes down which page was asked for, and nothing that stands behind it", async () => {
    await fetch(`${address}/sign-in/callback/google?code=secret-code&state=secret-state`, { redirect: "manual" });
    await (await fetch(`${address}/games?q=secret-search`)).text();
    expect(said.map((line) => line.replace(/\d+ ms/, "x ms"))).toEqual(["GET /sign-in/callback/google 302 x ms", "GET /games 200 x ms"]);
  });

  test("believes nobody who says which network they come from", async () => {
    await sql`truncate account_tries`;
    const send = (number: number) =>
      fetch(`${address}/sign-in`, { method: "POST", redirect: "manual", headers: { origin: address, "x-goodplay-network": `198.51.100.${number}`, "x-forwarded-for": `198.51.100.${number}` }, body: new URLSearchParams({ do: "link", email: newAddress() }) });
    for (let number = 0; number < 20; number++) expect(await (await send(number)).text()).toContain("Check your mail");
    expect(await (await send(20)).text()).toContain("That was a lot of tries");
  });

  test("goes by a proxy in front of it only when that was set up, and then by what the proxy itself has added", async () => {
    await sql`truncate account_tries`;
    const behind = serveSite(site.build, { assets: "nothing-here", proxyHeader: "X-Forwarded-For", log: () => {} }).listen(0, "127.0.0.1");
    await new Promise((resolve) => behind.once("listening", resolve));
    const there = `http://localhost:${(behind.address() as AddressInfo).port}`;
    const send = (made: string, real: string) =>
      fetch(`${there}/sign-in`, { method: "POST", redirect: "manual", headers: { origin: there, "x-forwarded-for": `${made}, ${real}` }, body: new URLSearchParams({ do: "link", email: newAddress() }) });
    for (let number = 0; number < 20; number++) await (await send(`198.51.100.${number}`, "192.0.2.1")).text();
    expect(await (await send("198.51.100.77", "192.0.2.1")).text()).toContain("That was a lot of tries");
    expect(await (await send("198.51.100.77", "192.0.2.2")).text()).toContain("Check your mail");
    behind.close();
  });

  test("lets nobody frame a page, and takes nothing that is far too big", async () => {
    const { headers } = await fetch(`${address}/sign-in`);
    expect(headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(headers.get("strict-transport-security")).toContain("max-age");
    expect(headers.get("vary")).toContain("Cookie");
    expect((await fetch(`${address}/account/list`, { method: "POST", body: "x".repeat(1_100_000) })).status).toBe(413);
  });
});

describe("the log", () => {
  test("has no password, link, token, address or game in it, also when something breaks", async () => {
    const said: string[] = [];
    for (const name of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, name).mockImplementation((...parts: unknown[]) => void said.push(parts.map((part) => (part instanceof Error ? `${part.stack} ${JSON.stringify(part, Object.getOwnPropertyNames(part))}` : String(part))).join(" ")));
    for (const stream of [process.stdout, process.stderr]) vi.spyOn(stream, "write").mockImplementation((text) => (said.push(String(text)), true));
    const [email, browser] = [newAddress("secret-name"), site.browser()];
    site.box.refuses = 1;
    const asked = browser.press("/sign-in", { do: "link", email });
    await asked;
    await browser.press("/sign-in", { do: "password", email, password: PASSWORD });
    await browser.comeByMail(newAddress("secret-name"));
    await browser.ask({ changes: loved(987_654) });
    await sql`alter table account_verdicts rename to gone_1`;
    await sql`alter table account_proofs rename to gone_2`;
    const broken = await Promise.all([
      browser.ask({ changes: loved(987_655) }), browser.press("/sign-in", { do: "link", email }), browser.press("/sign-in", { do: "google" }), browser.open("B".repeat(43)), browser.get("/sign-in/callback/steam?state=abc"), browser.get("/sign-in/callback/google?state=abc&code=secret-code"),
    ]);
    await sql`alter table gone_1 rename to account_verdicts`;
    await sql`alter table gone_2 rename to account_proofs`;
    vi.restoreAllMocks();
    expect(broken[0]!.status).toBe(500);
    for (const answer of broken) expect(await answer.text()).not.toMatch(/relation|gone_|postgres/i);
    const all = said.join("\n");
    // What broke and the kind of error, and nothing of what the error says.
    const lines = said.filter((line) => line.includes("failed"));
    expect(lines.length).toBeGreaterThan(3);
    for (const line of lines) expect(line).toMatch(/^[\w ]+ failed: \w+$/);
    expect(all).not.toMatch(/secret-name|secret-code|@example|98765|BBBB|state=/);
    expect(all).not.toContain(PASSWORD);
    for (const value of browser.cookies.values()) expect(all).not.toContain(value.slice(0, 20));
  });
});
