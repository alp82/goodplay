import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getMigrations } from "better-auth/db/migration";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { pathWithin } from "../app/account/path.ts";
import { makeAuth } from "../core/accounts/auth.ts";
import { Limits, networkOf } from "../core/accounts/limits.ts";
import { addressLetter, changedLetter, type Letter, linkLetter, passwordLetter } from "../core/accounts/letters.ts";
import { Post, sendWith } from "../core/accounts/mail.ts";
import { type AccountSettings, originFor, readAccountSettings } from "../core/accounts/settings.ts";
import { FRESH_FOR, readSteamAnswer, steamAddress } from "../core/accounts/steam.ts";
import { startFakeMailbox } from "../made-up/fake-mailbox.ts";
import { startFakeWays } from "../made-up/fake-ways.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
const SECRET = "x".repeat(40);
const SETTINGS: AccountSettings = { home: null, secret: SECRET, google: { clientId: "a", clientSecret: "b" }, discord: { clientId: "a", clientSecret: "b" }, mail: null };
afterEach(() => vi.restoreAllMocks());

describe("an answer from Steam", async () => {
  const fake = await startFakeWays({ clientId: "a", clientSecret: "b" });
  const giveBack = fake.takeOver();
  afterAll(async () => {
    giveBack();
    await fake.close();
  });
  const RETURN = "http://localhost:15470/sign-in/callback/steam?state=abc";
  /** Somebody comes back from Steam. `forge` changes the answer on the way. */
  const answer = (forge: ((answer: URLSearchParams) => void) | null = null) => {
    fake.visitor = { id: "76561198000000001" };
    fake.forge = forge;
    return new URL(fake.visit(steamAddress(RETURN))).searchParams;
  };
  const read = (search: URLSearchParams, returnTo = RETURN, now?: number) => readSteamAnswer(search, returnTo, now);

  test("says who it is", async () => {
    expect(await read(answer())).toMatchObject({ steamId: "76561198000000001" });
  });

  test("counts for nothing when Steam doesn't confirm it", async () => {
    const other = "https://steamcommunity.com/openid/id/76561198000000002";
    expect(await read(answer((fields) => (fields.set("openid.claimed_id", other), fields.set("openid.identity", other))))).toBeNull();
    expect(await read(answer((fields) => fields.set("openid.sig", "made up")))).toBeNull();
    // Steam confirms each one once.
    const once = answer();
    expect(await read(once)).not.toBeNull();
    expect(await read(once)).toBeNull();
  });

  const FORGERIES: [string, (fields: URLSearchParams) => void][] = [
    ["somebody on another server", (fields) => ["claimed_id", "identity"].forEach((name) => fields.set(`openid.${name}`, "https://steamcommunity.com.elsewhere.example/openid/id/1"))],
    ["somebody over http", (fields) => ["claimed_id", "identity"].forEach((name) => fields.set(`openid.${name}`, "http://steamcommunity.com/openid/id/1"))],
    ["a number with more behind it", (fields) => ["claimed_id", "identity"].forEach((name) => fields.set(`openid.${name}`, "https://steamcommunity.com/openid/id/1/../2"))],
    ["a number and a new line", (fields) => ["claimed_id", "identity"].forEach((name) => fields.set(`openid.${name}`, "https://steamcommunity.com/openid/id/1\n"))],
    ["two different names for one person", (fields) => fields.set("openid.identity", "https://steamcommunity.com/openid/id/1")],
    ["another server that should confirm it", (fields) => fields.set("openid.op_endpoint", "https://elsewhere.example/openid/login")],
    ["a way back to another site", (fields) => fields.set("openid.return_to", "https://elsewhere.example/sign-in/callback/steam?state=abc")],
    ["a way back from another visit", (fields) => fields.set("openid.return_to", RETURN.replace("abc", "xyz"))],
    ["a name that isn't signed", (fields) => fields.set("openid.signed", fields.get("openid.signed")!.replace("claimed_id,", ""))],
    ["no signature", (fields) => fields.delete("openid.sig")],
    ["a field that comes twice", (fields) => fields.append("openid.claimed_id", "https://steamcommunity.com/openid/id/2")],
    ["an answer to another question", (fields) => fields.set("openid.mode", "check_authentication")],
    ["no time", (fields) => fields.set("openid.response_nonce", "abc")],
  ];
  test.each(FORGERIES)("is refused with %s, and Steam isn't even asked", async (_, forge) => {
    const search = answer(forge);
    fake.asked.length = 0;
    expect(await read(search)).toBeNull();
    expect(fake.asked).toEqual([]);
  });

  test("is refused when it is old, or from the future", async () => {
    expect(await read(answer(), RETURN, Date.now() + FRESH_FOR + 2000)).toBeNull();
    expect(await read(answer(), RETURN, Date.now() - FRESH_FOR - 2000)).toBeNull();
  });

  test("is refused when it came back to another address than ours", async () => {
    const search = answer();
    search.set("state", "xyz");
    expect(await read(search)).toBeNull();
  });
});

describe("what is set up", () => {
  const home = { GOODPLAY_URL: "https://goodplay.example", GOODPLAY_SECRET: SECRET };

  test("on a public address there are no accounts without a secret, and no way that needs mail without a mail service", () => {
    expect(readAccountSettings({ GOODPLAY_URL: home.GOODPLAY_URL })).toBeNull();
    expect(readAccountSettings(home)).toMatchObject({ home: home.GOODPLAY_URL, google: null, discord: null, mail: null });
    expect(readAccountSettings({ ...home, SMTP_URL: "smtps://mail.example", MAIL_FROM: "GoodPlay <hello@goodplay.example>" })?.mail).toMatchObject({ smtp: "smtps://mail.example" });
  });

  test("mails come from GoodPlay, also when only an address is set", () => {
    const from = (value: string) => readAccountSettings({ ...home, SMTP_URL: "smtps://mail.example", MAIL_FROM: value })?.mail;
    for (const bare of ["hello@goodplay.example", " hello@goodplay.example ", "<hello@goodplay.example>"]) expect(from(bare)).toMatchObject({ from: "GoodPlay <hello@goodplay.example>" });
    for (const named of ["GoodPlay <hello@goodplay.example>", '"Good, Play" <hello@goodplay.example>', "Somebody Else <hello@goodplay.example>"]) expect(from(named)).toMatchObject({ from: named });
  });

  test("a way shows only with both of its keys", () => {
    expect(readAccountSettings({ ...home, GOOGLE_CLIENT_ID: "a", DISCORD_CLIENT_ID: "a", DISCORD_CLIENT_SECRET: "b" })).toMatchObject({ google: null, discord: { clientId: "a", clientSecret: "b" } });
  });

  test("a mistake is said and not passed over", () => {
    expect(() => readAccountSettings({ ...home, GOODPLAY_SECRET: "short" })).toThrow("at least 32");
    expect(() => readAccountSettings({ ...home, GOODPLAY_URL: "http://goodplay.example" })).toThrow("https://");
    expect(() => readAccountSettings({ ...home, SMTP_URL: "smtps://mail.example" })).toThrow("MAIL_FROM");
  });

  test("a link in a mail leads to our own address, whatever a request says about it", () => {
    const [publicOne, local] = [readAccountSettings(home)!, SETTINGS];
    for (const host of ["elsewhere.example", "localhost:15470", null]) expect(originFor(publicOne, host)).toBe("https://goodplay.example");
    expect(originFor(local, "localhost:15470")).toBe("http://localhost:15470");
    for (const host of ["elsewhere.example", "localhost.elsewhere.example", "localhost:1@elsewhere.example", "", null]) expect(originFor(local, host)).toBeNull();
  });
});

describe("cookies on a public address", () => {
  test("are only sent over https, only to this very site, and only this very site can set them", async () => {
    const auth = makeAuth(sql, { ...SETTINGS, home: "https://goodplay.example" }, "https://goodplay.example");
    const { headers } = await auth.api.signInSocial({ headers: new Headers(), body: { provider: "google", callbackURL: "/" }, returnHeaders: true });
    expect(headers.getSetCookie()).toHaveLength(1);
    for (const cookie of headers.getSetCookie()) {
      expect(cookie).toMatch(/^__Host-goodplay\./);
      for (const part of [/; Secure/i, /; Path=\/(;|$)/i, /; HttpOnly/i, /; SameSite=Lax/i]) expect(cookie).toMatch(part);
      expect(cookie).not.toMatch(/; Domain/i);
    }
  });
});

describe("the tables", () => {
  test("have everything that the library wants, except what we don't want to know about somebody", async () => {
    const { options } = makeAuth(sql, SETTINGS, "http://localhost:15470");
    const { toBeCreated, toBeAdded } = await getMigrations(options as never);
    expect(toBeCreated).toEqual([]);
    const missing = Object.fromEntries(toBeAdded.map(({ table, fields }) => [table, Object.keys(fields).toSorted()]));
    expect(missing).toEqual({
      accounts: ["image", "name"],
      account_sessions: ["ipAddress", "userAgent"],
      account_ways: ["accessToken", "accessTokenExpiresAt", "idToken", "refreshToken", "refreshTokenExpiresAt", "scope"],
    });
  });
});

describe("counting tries", () => {
  test("goes by one home, and not by one address of it", () => {
    expect(networkOf("203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("2001:db8:1:2:aaaa::1")).toBe(networkOf("2001:db8:1:2:bbbb:cccc:0:9"));
    // A customer can have as many networks as the fourth group has numbers.
    expect(networkOf("2001:db8:1:3::1")).toBe(networkOf("2001:db8:1:2::1"));
    expect(networkOf("2001:db8:2:2::1")).not.toBe(networkOf("2001:db8:1:2::1"));
    expect(networkOf("2001:DB8::1")).toBe("2001:db8:0");
    for (const nothing of ["", null, undefined, "somewhere", "1.2.3"]) expect(networkOf(nothing)).toBe("unknown");
  });

  test("begins anew after a while, and lets through exactly as many as it says when they all come at once", async () => {
    const limits = new Limits(sql, SECRET);
    const tries = await Promise.all(Array.from({ length: 30 }, () => limits.take("password for", "somebody")));
    expect(tries.filter((wait) => wait === null)).toHaveLength(10);
    expect(Math.max(...tries.map((wait) => wait ?? 0))).toBeLessThanOrEqual(15 * 60);
    expect(await limits.take("password for", "somebody else")).toBeNull();
    await sql`update account_tries set ends_at = now() - interval '1 second'`;
    expect(await limits.take("password for", "somebody")).toBeNull();
  });
});

describe("mails", () => {
  const letter: Letter = { to: "somebody@example.com", subject: "Hello", text: "A link: http://localhost/#abc", html: "<p>A link</p>" };

  test("shutdown wakes a retry that would outlast the server", async () => {
    const second = Promise.withResolvers<void>();
    let tries = 0;
    const post = new Post(async () => {
      tries += 1;
      if (tries === 2) second.resolve();
      if (tries < 3) throw new Error("busy");
    }, [1, 15_000]);
    post.add(async () => letter);
    await second.promise;
    await new Promise((resolve) => setTimeout(resolve, 5));
    await post.done();
    expect(tries).toBe(3);
  }, 2_000);

  test("go out again when the service is out of order for a moment", async () => {
    const box = await startFakeMailbox();
    box.refuses = 2;
    const post = new Post(sendWith({ smtp: box.url, from: "GoodPlay <hello@goodplay.example>" }), [1, 1]);
    post.add(async () => letter);
    await post.done();
    expect(box.mails).toEqual([expect.objectContaining({ to: letter.to, subject: "Hello", text: expect.stringContaining("http://localhost/#abc") })]);
    await box.close();
  });

  test("that can't be sent are given up, without a word about whom they were for", async () => {
    const said = vi.spyOn(console, "log").mockImplementation(() => {});
    const post = new Post(async ({ to }) => {
      throw Object.assign(new Error(`No mailbox for ${to}`), { code: "EENVELOPE" });
    }, [1]);
    post.add(async () => letter);
    await post.done();
    expect(said.mock.calls).toEqual([[expect.stringMatching(/^\S+Z A mail could not be sent: EENVELOPE$/)]]);
  });

  test("aren't held up by one that nobody takes, and that one is tried once", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const sent: string[] = [];
    let tries = 0;
    const post = new Post(async ({ to }) => {
      if (to === "nobody@example.com") tries += 1;
      if (to === "nobody@example.com") throw Object.assign(new Error("no"), { code: "EENVELOPE", responseCode: 550 });
      if (to === "later@example.com" && !sent.includes("first try")) return void (sent.push("first try"), await Promise.reject(Object.assign(new Error("busy"), { responseCode: 451 })));
      sent.push(to);
    }, [50, 50]);
    for (const to of ["nobody@example.com", "later@example.com", "somebody@example.com"]) post.add(async () => ({ ...letter, to }));
    await post.done();
    expect([tries, sent]).toEqual([1, ["first try", "somebody@example.com", "later@example.com"]]);
  });

  test("lie in a folder that only its owner can read, while somebody develops", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const folder = join(mkdtempSync(join(tmpdir(), "goodplay-")), "mails");
    await sendWith({ folder })(letter);
    const [file] = (await import("node:fs")).readdirSync(folder).filter((name) => name.endsWith(".txt"));
    expect(readFileSync(join(folder, file!), "utf8")).toContain("http://localhost/#abc");
    expect(statSync(join(folder, file!)).mode & 0o077).toBe(0);
    rmSync(join(folder, ".."), { recursive: true });
  });

  test("have the link in both forms, and nothing that a mail program would load from elsewhere", () => {
    const link = "http://localhost:15470/sign-in/mail#abc";
    for (const one of [linkLetter("a@example.com", link, { ways: null, withPassword: false }), linkLetter("a@example.com", link, { ways: ["google"], withPassword: true }), passwordLetter("a@example.com", link, { isKnown: true }), passwordLetter("a@example.com", link, { isKnown: false }), addressLetter("a@example.com", link)]) {
      expect(one.text).toContain(link);
      expect(one.html).toContain(link);
      expect(one.html).not.toMatch(/<img|src=|url\(|<script|<link/i);
    }
    expect(changedLetter("a@example.com", "http://localhost:15470").text).not.toContain("#");
  });
});

test("the covers beside the way in only decorate: when there are none just now, somebody can still sign in", async () => {
  vi.doMock("../app/taste/first-table.server.ts", () => ({ firstTable: () => Promise.reject(new Error("Busy")) }));
  const { coversFor } = await import("../app/account/covers.server.ts");
  vi.doUnmock("../app/taste/first-table.server.ts");
  expect(await coversFor()).toEqual([]);
});

describe("where somebody goes after signing in", () => {
  test("is a page of GoodPlay", () => {
    for (const [to, end] of [["/feel?more=weather.storm", "/feel?more=weather.storm"], ["/account", "/account"], ["/", "/"], ["/for-you#x", "/for-you"]]) expect(pathWithin(to)).toBe(end);
    for (const to of [null, "", "feel", "//elsewhere.example", "/\\elsewhere.example", "https://elsewhere.example", "javascript:alert(1)", "/sign-in", "/sign-in/mail", "/account/leave", `/${"x".repeat(3000)}`]) expect(pathWithin(to)).toBe("/for-you");
  });
});
