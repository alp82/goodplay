import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { serveSite } from "../app/serve.ts";
import { type Limit, Limits } from "../core/accounts/limits.ts";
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
/** What a cookie says, without what shows that it came from us. */
const withoutSignature = (cookie: string) => decodeURIComponent(cookie).split(".")[0]!;
const loved = (id: number, at = Date.now()) => ({ forget: null, states: [], games: [{ id, verdict: "loved" as const, at, changed: at, base: 0 }], traits: [] });

describe("nobody finds out who has an account", () => {
  /** What two people see who do the same, one with an address that is known here and one with an address that isn't. */
  async function both(page: string, fields: Record<string, string>) {
    const [known, unknown] = [newAddress("same-length"), newAddress("same-length")];
    const owner = site.browser();
    await owner.open(await owner.tokenFor(known, { do: "password", password: PASSWORD }, "/sign-up"));
    const seen = await Promise.all([known, unknown].map(async (email) => {
      const answer = await site.browser().press(page, { ...fields, email });
      const cookies = answer.headers.getSetCookie().map((cookie) => cookie.replace(/=[^;]*/, ""));
      return { status: answer.status, cookies, text: (await answer.text()).replaceAll(email, "THEM").replace(/nonce="[^"]*"/g, "") };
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
  beforeEach(() => sql`truncate account_tries`);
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

  const limits = () => new Limits(sql, process.env.GOODPLAY_SECRET!);
  /** As if somebody had tried so often already. */
  const tried = (limit: Limit, whom: string, tries: number) =>
    sql`insert into account_tries ${sql({ key: limits().key(limit, whom), tries, ends_at: new Date(Date.now() + 3600_000) })} on conflict (key) do update set tries = excluded.tries`;

  test("on all mails together, known or not", async () => {
    const [known, unknown, added] = [newAddress(), newAddress(), newAddress()];
    await site.browser().comeByMail(known);
    await tried("mails of all", "", 298);
    for (let last = 0; last < 2; last++) expect(await (await site.browser().press("/sign-in", { do: "link", email: newAddress() })).text()).toContain("Check your mail");
    for (const email of [known, unknown]) {
      for (const wish of ["link", "forgot"]) expect(await (await site.browser().press("/sign-in", { do: wish, email })).text()).toMatch(/Too many mails are going out right now\. Try again in \d+ minutes/);
    }
    // The page of the account asks with a script.
    const steam = site.browser();
    await steam.comeWith("steam", { id: newNumber() });
    expect(await (await steam.press("/account.data", { account: (await steam.account())!, do: "address", email: added })).text()).toContain("isFull");
    // In the next hour they go out again, and none of those has.
    await sql`update account_tries set ends_at = now() - interval '1 second'`;
    await site.browser().comeByMail(newAddress());
    expect(site.box.mails.filter(({ to }) => [known, unknown, added].includes(to))).toHaveLength(1);
  });

  test("a password sign-in clears expired tries from elsewhere, even just after another sign-in", async () => {
    const email = newAddress();
    const owner = site.browser();
    await owner.open(await owner.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up"));
    await sql`insert into account_tries (key, tries, ends_at) values ('expired', 1, now() - interval '1 minute')`;
    expect((await site.browser().press("/sign-in", { do: "password", email, password: PASSWORD })).status).toBe(302);
    expect(await sql`select from account_tries where key = 'expired'`).toHaveLength(0);
  });

  test("on one network, and what it tries after that uses up nobody else's", async () => {
    const [busy, email] = ["198.51.100.17", newAddress()];
    const owner = site.browser();
    await owner.open(await owner.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up"));
    await sql`truncate account_tries`;
    await tried("mails from", busy, 20);
    await tried("passwords from", busy, 40);
    await tried("mails of all", "", 299);
    for (let count = 0; count < 12; count++) {
      for (const fields of [{ do: "link" }, { do: "password", password: "a wrong password" }] as Record<string, string>[]) expect(await (await site.browser(busy).press("/sign-in", { ...fields, email })).text()).toContain(TOO_OFTEN);
    }
    expect((await site.browser().press("/sign-in", { do: "password", email, password: PASSWORD })).status).toBe(302);
    expect(await (await site.browser().press("/sign-in", { do: "link", email })).text()).toContain("Check your mail");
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

  test("is told as well when the browser that comes back isn't signed in any more", async () => {
    const email = newAddress();
    const browser = await site.browser().comeByMail(email);
    const id = await browser.account();
    const back = await browser.goTo("google", { id: newNumber(), email: newAddress(), isConfirmed: true }, { page: "/account", fields: { do: "connect", way: "google" } });
    // Only the cookie that says who they are is gone. The visit to Google still belongs to this browser.
    browser.cookies.delete("goodplay.session_token");
    await browser.get(back);
    expect(await sql`select way from account_ways where account_id = ${id}`).toEqual([{ way: "google" }]);
    expect((await site.box.newest(email, 2)).subject).toBe("Google was connected");
  });

  test("is told as well when it opens the account because both have the same address", async () => {
    const [email, person] = [newAddress(), { id: newNumber() }];
    await site.browser().comeByMail(email);
    await site.browser().comeWith("google", { ...person, email, isConfirmed: true });
    expect((await site.box.newest(email, 2)).subject).toBe("Google was connected");
    // Once, and not each time that they come that way. An account that has just begun tells nobody anything either.
    await site.browser().comeWith("google", { ...person, email, isConfirmed: true });
    const fresh = newAddress();
    await site.browser().comeWith("discord", { id: newNumber(), email: fresh, isConfirmed: true });
    await site.browser().comeWith("discord", { id: newNumber(), email, isConfirmed: true });
    expect((await site.box.newest(email, 3)).subject).toBe("Discord was connected");
    expect(site.box.mails.filter(({ to }) => to === fresh || to === email)).toHaveLength(3);
  });
});

describe("somebody who sends their list again and again", () => {
  test("takes no page from anybody: one account has one turn at a time, and all of them together a share of the connections", async () => {
    const [one, other, reader] = [await site.browser().comeByMail(newAddress()), await site.browser().comeByMail(newAddress()), site.browser()];
    const ids = [(await one.account())!, (await other.account())!];
    for (const browser of [one, other]) await browser.ask({ changes: loved(1) });
    let letGo = () => {};
    const holds = new Promise<void>((resolve) => (letGo = resolve));
    // Whatever writes to these two lists takes very long.
    let isHeld = () => {};
    const held = new Promise<void>((resolve) => (isHeld = resolve));
    const holding = sql.begin(async (tx) => {
      await tx`select from account_lists where account_id in ${tx(ids)} for update`;
      isHeld();
      await holds;
    });
    await held;
    const send = (browser: typeof one, count: number) => Array.from({ length: count }, (_, index) => browser.ask({ changes: loved(index + 2) }).then(({ status }) => status));
    const soon = <T>(answer: Promise<T>) => Promise.race([answer, new Promise((resolve) => setTimeout(resolve, 5000, "nobody answers"))]);
    // More of them than the site has connections, and one more than may wait: that one is told so while the others stand in line.
    const sent = send(one, 12);
    const refused = await soon(Promise.race(sent));
    sent.push(...send(other, 6));
    const page = await soon(reader.get("/games").then(async (answer) => (await answer.text(), answer.status)));
    letGo();
    await holding;
    expect(refused).toBe(429);
    expect(page).toBe(200);
    // And nothing of what they said is lost.
    expect((await Promise.all(sent)).toSorted()).toEqual([...Array.from({ length: 17 }, () => 200), 429]);
    expect(await sql`select from account_verdicts where account_id in ${sql(ids)}`).toHaveLength(2 + 17);
  }, 20_000);

  test("gets no more than a long list in one go", async () => {
    const browser = await site.browser().comeByMail(newAddress());
    const words = (count: number) => ({ ...loved(1), games: Array.from({ length: count }, (_, index) => loved(index + 1).games[0]!) });
    expect((await browser.ask({ changes: words(500) })).status).toBe(200);
    expect((await browser.ask({ changes: words(501) })).status).toBe(400);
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

  test("can't pretend that Google has said something", async () => {
    // Somebody follows a link to the way in. What it says about an error comes from whoever wrote the link.
    const [steam, onSteam] = [site.browser(), { id: newNumber() }];
    await steam.comeWith("steam", onSteam);
    const id = await steam.account();
    for (const error of ["account_already_linked_to_different_user", "access_denied", "made_up"]) {
      const person = { id: newNumber(), email: newAddress(), isConfirmed: true };
      await site.browser().comeWith("google", person);
      const to = `/feel?error=${error}&more=weather.storm`;
      await steam.comeWith("steam", onSteam);
      expect(await steam.comeWith("google", person, { page: `/sign-in?${new URLSearchParams({ to })}` })).toBe(to);
      // They wanted to sign in with Google and have, and the account from Steam is still one of its own.
      expect(await steam.account()).not.toBe(id);
      expect(await sql`select id from accounts where id = ${id}`).toHaveLength(1);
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
  const home = "https://goodplay.example";

  /** The site as it runs behind a proxy that ends the encryption: the page came over https, and what gets here says http. */
  async function atHome(visit: (newBrowser: () => { cookies: Map<string, string>; send: (path: string, fields: Record<string, string>, from?: string) => Promise<Response> }) => Promise<void>) {
    const world = globalThis as { goodplayAccounts?: unknown };
    const before = world.goodplayAccounts;
    Object.assign(process.env, { GOODPLAY_URL: home });
    delete world.goodplayAccounts;
    const server = serveSite({ en: site.build, de: site.build }, { assets: "nothing-here", home, log: () => {} }).listen(0, "127.0.0.1");
    try {
      await new Promise((resolve) => server.once("listening", resolve));
      await visit(() => {
        const cookies = new Map<string, string>();
        const send = async (path: string, fields: Record<string, string>, from = home) => {
          const answer = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
            method: "POST", redirect: "manual", body: new URLSearchParams(fields), headers: { origin: from, cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") },
          });
          for (const cookie of answer.headers.getSetCookie()) cookies.set(cookie.slice(0, cookie.indexOf("=")), cookie.slice(cookie.indexOf("=") + 1, cookie.indexOf(";")));
          return answer;
        };
        return { cookies, send };
      });
    } finally {
      server.close();
      process.env.GOODPLAY_URL = "";
      world.goodplayAccounts = before;
    }
  }

  test("works behind a proxy that ends the encryption, from asking for a link to signing out", () =>
    atHome(async (newBrowser) => {
      const [{ cookies, send }, email] = [newBrowser(), newAddress()];
      expect(await (await send("/sign-in", { do: "link", email })).text()).toContain("Check your mail");
      const { text } = await site.box.newest(email);
      expect(text).toContain(`${home}/sign-in/mail#`);
      expect((await send("/sign-in/mail", { token: tokenIn(text) })).headers.get("location")).toBe("/for-you");
      expect([...cookies.keys()]).toContain("__Host-goodplay.session_token");
      expect(new URL((await send("/sign-in", { do: "google" })).headers.get("location")!).searchParams.get("redirect_uri")).toBe(`${home}/sign-in/callback/google`);
      for (const elsewhere of ["https://elsewhere.example", "http://goodplay.example"]) expect((await send("/sign-in", { do: "link", email }, elsewhere)).status).toBeGreaterThanOrEqual(400);
    }));

  test("knows the browser that asked for a link only by a cookie that it has signed, under a name that no other site can give one", () =>
    atHome(async (newBrowser) => {
      const [asked, other, email] = [newBrowser(), newBrowser(), newAddress()];
      await asked.send("/sign-up", { do: "password", email, password: PASSWORD });
      const token = tokenIn((await site.box.newest(email)).text);
      const [name, signed] = [...asked.cookies].find(([key]) => key.endsWith("asked"))!;
      expect(name).toBe("__Host-goodplay.asked");
      const bare = withoutSignature(signed);
      for (const [as, value] of [[name, bare], [name, `${bare}.made-up`], ["goodplay.asked", bare], ["goodplay.asked", signed], ["__Secure-goodplay.asked", signed]] as const) {
        other.cookies.clear();
        other.cookies.set(as, value);
        // For GoodPlay it is another browser, so the password that was typed in the first one doesn't count here.
        expect(await (await other.send("/sign-in/mail", { token, sure: "" })).text()).toContain("Choose a password");
      }
      expect((await asked.send("/sign-in/mail", { token })).headers.get("location")).toBe("/for-you");
    }));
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

  test("of ours are signed, so a made-up one makes no browser the one that asked for a link", async () => {
    const [asked, other, email] = [site.browser(), site.browser(), newAddress()];
    const token = await asked.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up");
    other.cookies.set("goodplay.asked", withoutSignature(asked.cookies.get("goodplay.asked")!));
    expect(await (await other.open(token, { sure: "" })).text()).toContain("Choose a password");
    await other.open(token, { sure: "", password: "the password of the owner" });
    expect(await other.account()).not.toBeNull();
    // The one that was typed elsewhere never counted.
    expect((await asked.press("/sign-in", { do: "password", email, password: PASSWORD })).status).toBe(200);
    expect(await asked.account()).toBeNull();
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
    server = serveSite({ en: site.build, de: site.build }, { assets: "nothing-here", home: "https://goodplay.example", log: (line) => said.push(line) }).listen(0, "127.0.0.1");
    await new Promise((resolve) => server!.once("listening", resolve));
    address = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server?.close());

  test("writes down which page was asked for, and nothing that stands behind it", async () => {
    await fetch(`${address}/sign-in/callback/google?code=secret-code&state=secret-state`, { redirect: "manual" });
    await (await fetch(`${address}/games?q=secret-search`)).text();
    const parsed = said.map((line) => JSON.parse(line) as { part: string; method: string; path: string; status: number; ms: number; rid: string; msg: string });
    expect(parsed.map(({ part, method, path, status }) => ({ part, method, path, status }))).toEqual([
      { part: "site", method: "GET", path: "/sign-in/callback/google", status: 302 },
      { part: "site", method: "GET", path: "/games", status: 200 },
    ]);
    for (const entry of parsed) {
      expect(entry.rid).toMatch(/^req-[0-9a-f]{12}$/);
      expect(entry.msg).toContain(entry.rid);
      expect(JSON.stringify(entry)).not.toMatch(/secret/);
    }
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
    const behind = serveSite({ en: site.build, de: site.build }, { assets: "nothing-here", inFront: { proxyHeader: "X-Forwarded-For" }, log: () => {} }).listen(0, "127.0.0.1");
    await new Promise((resolve) => behind.once("listening", resolve));
    const there = `http://localhost:${(behind.address() as AddressInfo).port}`;
    const send = (made: string, real: string) =>
      fetch(`${there}/sign-in`, { method: "POST", redirect: "manual", headers: { origin: there, "x-forwarded-for": `${made}, ${real}` }, body: new URLSearchParams({ do: "link", email: newAddress() }) });
    for (let number = 0; number < 20; number++) await (await send(`198.51.100.${number}`, "192.0.2.1")).text();
    expect(await (await send("198.51.100.77", "192.0.2.1")).text()).toContain("That was a lot of tries");
    expect(await (await send("198.51.100.77", "192.0.2.2")).text()).toContain("Check your mail");
    behind.close();
  });

  test.for(["/sign-in", "/sign-up", "/sign-in/mail", "/account", "/account.data", "/games", "/health", "/sign-in/callback/google", "/share/missing", "/nothing"])("refuses before reading a POST to %s", async (path) => {
    const form = ["/sign-in", "/sign-up", "/sign-in/mail", "/account", "/account.data"].includes(path);
    let read = false;
    const body = new ReadableStream({
      pull(controller) {
        read = true;
        controller.close();
      },
    }, { highWaterMark: 0 });
    const headers = { origin: HOME, "content-length": form ? "16385" : "1", "content-type": "application/x-www-form-urlencoded" };
    const response = await site.handle(new Request(HOME + path, { method: "POST", headers, body, duplex: "half" } as RequestInit));
    expect([response.status, read]).toEqual([form ? 413 : 405, false]);
  });

  test.for(["/health", "/robots.txt"])("OPTIONS still gives the loader's answer at %s", async (path) => {
    const get = await fetch(address + path);
    const expected = [get.status, await get.text()];
    const options = await fetch(address + path, { method: "OPTIONS" });
    expect([options.status, await options.text()]).toEqual(expected);
    const empty = await site.handle(new Request(HOME + path, { method: "OPTIONS", body: "", headers: { "content-length": "0" } }));
    expect([empty.status, await empty.text()]).toEqual(expected);
  });

  test("closes a stalled upload and refuses bad headers without waiting for the body", async () => {
    function partial(path: string, method = "POST", length = 50, origin = address) {
      return new Promise<number | undefined>((resolve) => {
        const post = request(address + path, { method, agent: false, headers: { origin, "content-length": length, "content-type": "application/x-www-form-urlencoded" } });
        let status: number | undefined;
        post.on("response", (response) => {
          status = response.statusCode;
          response.resume();
        });
        post.on("error", () => {});
        post.on("close", () => resolve(status));
        post.write("x");
      });
    }
    const stalled = partial("/sign-in");
    expect(await partial("/steam-games")).toBe(400);
    expect(await partial("/planet/covers", "POST", 4001)).toBe(400);
    expect(await partial("/taste/ask", "PUT")).toBe(405);
    expect(await partial("/account/leave", "POST", 50, "null")).toBe(403);
    expect(await stalled).toBeUndefined();
    expect((await fetch(address + "/sign-in")).status).toBe(200);
  }, 13_000);

  test("lets nobody frame a page, and takes nothing that is far too big", async () => {
    const { headers } = await fetch(`${address}/sign-in`);
    expect(headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(headers.get("strict-transport-security")).toMatch(/^max-age=\d{8}; includeSubDomains$/);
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
    vi.stubEnv("STEAM_WEB_API_KEY", "made-up-key");
    const library = { account: await browser.account(), changes: loved(987_654), since: 0, now: Date.now(), steam: { revision: 0, games: [[987_653, 878787, 1234567890123]] } };
    expect((await browser.json("/account/list", library, { "x-goodplay-library": "1" })).status).toBe(200);
    library.steam.games[0]![0] = 1;
    expect((await browser.json("/account/list", library, { "x-goodplay-library": "1" })).status).toBe(200);
    await sql`alter table account_verdicts rename to gone_1`;
    await sql`alter table account_proofs rename to gone_2`;
    const broken = await Promise.all([
      browser.json("/account/list", { ...library, changes: loved(987_655) }, { "x-goodplay-library": "1" }), browser.press("/sign-in", { do: "link", email }), browser.press("/sign-in", { do: "google" }), browser.open("B".repeat(43)), browser.get("/sign-in/callback/steam?state=abc"), browser.get("/sign-in/callback/google?state=abc&code=secret-code"),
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
    for (const line of lines) expect(line).toMatch(/^\S+Z [\w ]+ failed: \w+( [A-Z0-9_]+)?( at [\w.$<> ]+(\(?[\w.-]+:\d+\)?)?)?$/);
    expect(all).not.toMatch(/secret-name|secret-code|@example|98765|878787|1234567890123|BBBB|state=/);
    expect(all).not.toContain(PASSWORD);
    expect(all).not.toContain("made-up-key");
    vi.unstubAllEnvs();
    for (const value of browser.cookies.values()) expect(all).not.toContain(value.slice(0, 20));
  });
});
