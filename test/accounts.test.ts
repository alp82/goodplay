import { beforeAll, describe, expect, test } from "vitest";
import type { ListAnswer } from "../core/taste/changes.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { HOME, newAddress, newNumber, openSite, type Site, tokenIn } from "./support/accounts.ts";
import { testDatabase } from "./support/database.ts";
import { ODD_WORDS } from "./support/odd-words.ts";

const sql = await testDatabase();
let site: Site;
beforeAll(async () => {
  await loadMadeUpCatalog(sql);
  site = await openSite(sql);
}, 60_000);

const PASSWORD = "a long and good password";
const loved = (id: number, at = Date.now()) => ({ forget: null, states: [], games: [{ id, verdict: "loved" as const, at, changed: at, base: 0 }], traits: [] });
const accountsWith = async (email: string) => (await sql<{ id: string }[]>`select id from accounts where email = ${email}`).map(({ id }) => id);
const countAccounts = async () => (await sql`select from accounts`).length;
const waysOf = async (id: string) => (await sql<{ way: string }[]>`select way from account_ways where account_id = ${id} order by way`).map(({ way }) => way);

test.each(ODD_WORDS)("a problem that nobody has written about shows none: %s", async (word) => {
  const page = await site.browser().get(`/sign-in?problem=${encodeURIComponent(word)}`);
  expect(page.status).toBe(200);
  expect(await page.text()).not.toContain("sign-problem");
});

describe("every way in, from the first click to the page where somebody was", () => {
  test.each(["google", "discord"] as const)("%s", async (way) => {
    const [browser, email] = [site.browser(), newAddress()];
    const person = { id: newNumber(), email, isConfirmed: true };
    expect(await browser.comeWith(way, person, { page: "/sign-up?to=%2Ffeel%3Fmore%3Dweather.storm" })).toBe("/feel?more=weather.storm");
    const id = await browser.account();
    expect(await accountsWith(email)).toEqual([id]);
    expect(await waysOf(id!)).toEqual([way]);
    // The next time they come back to the same one, from any browser.
    const other = site.browser();
    expect(await other.comeWith(way, person)).toBe("/for-you");
    expect(await other.account()).toBe(id);
  });

  test("Steam, which gives no address", async () => {
    const [browser, other, person] = [site.browser(), site.browser(), { id: newNumber() }];
    expect(await browser.comeWith("steam", person)).toBe("/for-you");
    const id = await browser.account();
    expect(id).not.toBeNull();
    expect(await (await browser.get("/account")).text()).not.toContain(".invalid");
    await other.comeWith("steam", person);
    expect(await other.account()).toBe(id);
  });

  test("Steam in two tabs at once, for the first time: both are in the same account", async () => {
    for (let round = 0; round < 8; round++) {
      const [tabs, person] = [[site.browser(), site.browser(), site.browser()], { id: newNumber() }];
      const before = await countAccounts();
      const backs: string[] = [];
      for (const tab of tabs) backs.push(await tab.goTo("steam", person));
      const ends = await Promise.all(tabs.map((tab, index) => tab.get(backs[index]!)));
      expect(ends.map((end) => end.headers.get("location"))).toEqual(["/for-you", "/for-you", "/for-you"]);
      const ids = await Promise.all(tabs.map((tab) => tab.account()));
      expect(new Set(ids).size).toBe(1);
      expect(await waysOf(ids[0]!)).toEqual(["steam"]);
      expect(await countAccounts()).toBe(before + 1);
    }
  });

  test("Google or Discord in two tabs at once leaves no account without a way in", async () => {
    for (const way of ["google", "discord"] as const) {
      const [tabs, person] = [[site.browser(), site.browser()], { id: newNumber(), email: newAddress(), isConfirmed: way === "google" }];
      const before = await countAccounts();
      const backs: string[] = [];
      for (const tab of tabs) backs.push(await tab.goTo(way, person));
      await Promise.all(tabs.map((tab, index) => tab.get(backs[index]!)));
      expect(await countAccounts()).toBe(before + 1);
    }
  });

  test("a link by mail", async () => {
    const [browser, email] = [site.browser(), newAddress()];
    const sent = await browser.press("/sign-in", { do: "link", email });
    expect(await sent.text()).toContain("Check your mail");
    const mail = await site.box.newest(email);
    expect(mail.subject).toMatch(/GoodPlay/);
    const opened = await browser.open(tokenIn(mail.text));
    expect([opened.status, opened.headers.get("location")]).toEqual([302, "/for-you"]);
    expect(await accountsWith(email)).toEqual([await browser.account()]);
  });

  test.each(["/sign-up", "/sign-up.data"])("an address and a password (%s, without a script and with it)", async (page) => {
    const [browser, email] = [site.browser(), newAddress()];
    await browser.open(await browser.tokenFor(email, { do: "password", password: PASSWORD }, page));
    const id = await browser.account();
    expect(id).not.toBeNull();
    const other = site.browser();
    const wrong = await other.press("/sign-in", { do: "password", email, password: "another password" });
    expect([wrong.status, await wrong.text()]).toEqual([200, expect.stringContaining("Email and password don’t go together.")]);
    expect((await other.press("/sign-in", { do: "password", email: email.toUpperCase(), password: PASSWORD })).status).toBe(302);
    expect(await other.account()).toBe(id);
  });

  test("whoever cancels at Google, Discord or Steam is back at the way in, without an error", async () => {
    for (const way of ["google", "discord", "steam"] as const) expect(await site.browser().comeWith(way, null, { page: "/sign-in?to=%2Ffeel" })).toBe("/sign-in?to=%2Ffeel");
  });
});

describe("one person has one account", () => {
  test("Google yesterday and a link by mail today", async () => {
    const [email, google, mail] = [newAddress(), site.browser(), site.browser()];
    await google.comeWith("google", { id: newNumber(), email, isConfirmed: true });
    await mail.comeByMail(email);
    expect(await mail.account()).toBe(await google.account());
  });

  test("a link by mail yesterday, and Google and Discord today", async () => {
    const [email, mail, google, discord] = [newAddress(), site.browser(), site.browser(), site.browser()];
    await mail.comeByMail(email);
    await google.comeWith("google", { id: newNumber(), email: email.toUpperCase(), isConfirmed: true });
    await discord.comeWith("discord", { id: newNumber(), email, isConfirmed: true });
    const id = await mail.account();
    expect([await google.account(), await discord.account()]).toEqual([id, id]);
    expect(await waysOf(id!)).toEqual(["discord", "google"]);
  });

  test("Google yesterday, and signing up with a password today: the mail leads into the same account, which has a password from then on", async () => {
    const [email, google, other, third] = [newAddress(), site.browser(), site.browser(), site.browser()];
    await google.comeWith("google", { id: newNumber(), email, isConfirmed: true });
    const id = await google.account();
    await other.open(await other.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up"));
    expect(await other.account()).toBe(id);
    await third.press("/sign-in", { do: "password", email, password: PASSWORD });
    expect(await third.account()).toBe(id);
  });

  test("the mail says how they came before", async () => {
    const [email, browser] = [newAddress(), site.browser()];
    await browser.comeWith("google", { id: newNumber(), email, isConfirmed: true });
    await site.browser().tokenFor(email);
    expect((await site.box.newest(email)).text).toContain("Google");
  });

  test("Steam yesterday and Google today: connecting one of them joins both, with both lists", async () => {
    const [email, steam, google] = [newAddress(), site.browser(), site.browser()];
    const [onSteam, onGoogle] = [{ id: newNumber() }, { id: newNumber(), email, isConfirmed: true }];
    await steam.comeWith("steam", onSteam);
    await steam.ask({ changes: loved(1) });
    await google.comeWith("google", onGoogle);
    await google.ask({ changes: loved(2) });
    expect(await google.account()).not.toBe(await steam.account());
    expect(await google.connect("steam", onSteam)).toBe("/account");
    const { account, form } = (await (await google.ask()).json()) as ListAnswer;
    expect(form!.games.map(({ id }) => id).toSorted()).toEqual([1, 2]);
    expect(await waysOf(account)).toEqual(["google", "steam"]);
    // From now on Steam leads there as well.
    const again = site.browser();
    await again.comeWith("steam", onSteam);
    expect(await again.account()).toBe(account);
  });

  test("the same from the other side: whoever came with Steam connects Google, and is in the joined account", async () => {
    const [email, steam] = [newAddress(), site.browser()];
    const [onSteam, onGoogle] = [{ id: newNumber() }, { id: newNumber(), email, isConfirmed: true }];
    await site.browser().comeWith("google", onGoogle);
    await steam.comeWith("steam", onSteam);
    expect(await steam.connect("google", onGoogle)).toBe("/account");
    expect(await steam.account()).toBe((await accountsWith(email))[0]);
  });

  test("Steam yesterday, then Google connected, and a link by mail today: the address from Google leads into the same account", async () => {
    const [steam, person] = [site.browser(), { id: newNumber(), email: newAddress(), isConfirmed: true }];
    await steam.comeWith("steam", { id: newNumber() });
    const id = await steam.account();
    expect(await steam.connect("google", person)).toBe("/account");
    expect(await accountsWith(person.email)).toEqual([id]);
    expect(await (await site.browser().comeByMail(person.email)).account()).toBe(id);
  });

  test("the same when that address has an account already: both become one", async () => {
    const [steam, email] = [site.browser(), newAddress()];
    const byMail = await (await site.browser().comeByMail(email)).account();
    await steam.comeWith("steam", { id: newNumber() });
    await steam.ask({ changes: loved(1) });
    expect(await steam.connect("discord", { id: newNumber(), email, isConfirmed: true })).toBe("/account");
    expect([await steam.account(), await waysOf(byMail!)]).toEqual([byMail, ["discord", "steam"]]);
    expect((await sql`select from account_verdicts where account_id = ${byMail}`)).toHaveLength(1);
  });

  test("an address that isn't confirmed at Discord doesn't get into the account that connects it", async () => {
    const [steam, email] = [site.browser(), newAddress()];
    await steam.comeWith("steam", { id: newNumber() });
    await steam.connect("discord", { id: newNumber(), email, isConfirmed: false });
    expect(await accountsWith(email)).toEqual([]);
  });

  test("two accounts with an address each stay apart, and the page says so", async () => {
    const [one, other, onDiscord] = [site.browser(), site.browser(), { id: newNumber(), email: newAddress(), isConfirmed: true }];
    await one.comeByMail(newAddress());
    await other.comeWith("discord", onDiscord);
    const [idOfOne, idOfOther] = [await one.account(), await other.account()];
    const back = await one.connect("discord", onDiscord);
    expect(back).toBe("/account?problem=taken&way=discord");
    expect(await (await one.get(back)).text()).toContain("already belongs to another GoodPlay account");
    expect([await one.account(), await other.account()]).toEqual([idOfOne, idOfOther]);
    expect(await waysOf(idOfOne!)).toEqual([]);
  });

  test("somebody from Steam adds an address by mail, also one that already has an account", async () => {
    const [fresh, known, steam] = [newAddress(), newAddress(), site.browser()];
    await steam.comeWith("steam", { id: newNumber() });
    const id = await steam.account();
    expect((await steam.open(await steam.tokenFor(fresh, { do: "address" }, "/account"))).headers.get("location")).toBe("/account");
    expect(await accountsWith(fresh)).toEqual([id]);

    await site.browser().comeByMail(known);
    const second = site.browser();
    await second.comeWith("steam", { id: newNumber() });
    await second.open(await second.tokenFor(known, { do: "address" }, "/account"));
    expect(await second.account()).toBe((await accountsWith(known))[0]);
  });

  test("the last way in can't be taken away", async () => {
    const [steam, person] = [site.browser(), { id: newNumber() }];
    await steam.comeWith("steam", person);
    const id = (await steam.account())!;
    await steam.press("/account", { do: "disconnect", way: "steam" });
    expect(await waysOf(id)).toEqual(["steam"]);
    await steam.connect("discord", { id: newNumber() });
    await steam.press("/account", { do: "disconnect", way: "steam" });
    expect(await waysOf(id)).toEqual(["discord"]);
  });
});

describe("taking a way away", () => {
  test("signs out the other browsers that came in that way, and no more", async () => {
    const [email, onDiscord] = [newAddress(), { id: newNumber(), email: newAddress(), isConfirmed: true }];
    const [here, there, byMail, byPassword] = [site.browser(), site.browser(), site.browser(), site.browser()];
    await byMail.open(await byMail.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up"));
    await byMail.connect("discord", onDiscord);
    await byPassword.press("/sign-in", { do: "password", email, password: PASSWORD });
    const steam = { id: newNumber() };
    await byMail.connect("steam", steam);
    const onSteam = site.browser();
    await onSteam.comeWith("steam", steam);
    for (const browser of [here, there]) await browser.comeWith("discord", onDiscord);
    const id = await here.account();
    const all = [here, there, byMail, byPassword, onSteam];
    const whoIsIn = () => Promise.all(all.map(async (browser) => (await browser.account()) === id));
    expect(await whoIsIn()).toEqual([true, true, true, true, true]);
    // Whoever does it stays, although they came in that way themselves.
    await here.press("/account", { do: "disconnect", way: "discord" });
    expect(await whoIsIn()).toEqual([true, false, true, true, true]);
    await here.press("/account", { do: "disconnect", way: "credential" });
    expect(await whoIsIn()).toEqual([true, false, true, false, true]);
    await here.press("/account", { do: "disconnect", way: "steam" });
    expect(await whoIsIn()).toEqual([true, false, true, false, false]);
  });

  test("that is the last one signs nobody out", async () => {
    const [one, other, person] = [site.browser(), site.browser(), { id: newNumber() }];
    for (const browser of [one, other]) await browser.comeWith("steam", person);
    await one.press("/account", { do: "disconnect", way: "steam" });
    expect(await other.account()).toBe(await one.account());
  });
});

describe("an address that nobody has confirmed", () => {
  test.each(["google", "discord"] as const)("from %s never opens an account that is there", async (way) => {
    const [email, owner, thief] = [newAddress(), site.browser(), site.browser()];
    await owner.comeByMail(email);
    const id = await owner.account();
    await thief.comeWith(way, { id: newNumber(), email, isConfirmed: false });
    expect(await thief.account()).not.toBe(id);
    expect(await waysOf(id!)).toEqual([]);
  });

  test.each(["google", "discord"] as const)("from %s waits for nobody either: whoever really has it gets an account of their own", async (way) => {
    const [email, owner, thief] = [newAddress(), site.browser(), site.browser()];
    await thief.comeWith(way, { id: newNumber(), email, isConfirmed: false });
    await owner.comeByMail(email);
    expect(await owner.account()).not.toBe(await thief.account());
    expect(await waysOf((await owner.account())!)).toEqual([]);
  });

  test("with a password that a stranger has chosen: the owner's click makes the account, and that password doesn't open it", async () => {
    const [email, owner, thief] = [newAddress(), site.browser(), site.browser()];
    const token = await thief.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up");
    // They are asked for a password of their own, because this isn't the browser where the first one was typed.
    const asked = await owner.open(token, { sure: "" });
    expect(await asked.text()).toContain("Choose a password");
    expect(await accountsWith(email)).toEqual([]);
    await owner.open(token, { sure: "", password: "the password of the owner" });
    expect(await owner.account()).toBe((await accountsWith(email))[0]);
    expect((await thief.press("/sign-in", { do: "password", email, password: PASSWORD })).status).toBe(200);
    expect(await thief.account()).toBeNull();
  });

  test("with a password that a stranger has chosen, for somebody who has an account already", async () => {
    const [email, owner, thief] = [newAddress(), site.browser(), site.browser()];
    await owner.comeByMail(email);
    await thief.press("/sign-up", { do: "password", email, password: PASSWORD });
    expect((await thief.press("/sign-in", { do: "password", email, password: PASSWORD })).status).toBe(200);
    expect(await waysOf((await owner.account())!)).toEqual([]);
  });

  test("never belongs to an account in the database", async () => {
    await expect(sql`insert into accounts (id, email, email_verified) values ('x', 'x@example.com', false)`).rejects.toThrow(/check constraint/);
  });
});

describe("links from a mail", () => {
  test("work once", async () => {
    const [email, browser, other] = [newAddress(), site.browser(), site.browser()];
    const token = await browser.tokenFor(email);
    expect((await browser.open(token)).status).toBe(302);
    expect(await (await browser.open(token)).text()).toContain("This link is used up");
    expect(await (await other.open(token, { sure: "" })).text()).toContain("This link is used up");
  });

  test("let one in when two open the same one at the same time", async () => {
    const [email, browser] = [newAddress(), site.browser()];
    const token = await browser.tokenFor(email);
    const answers = await Promise.all(Array.from({ length: 6 }, () => browser.open(token)));
    expect(answers.filter(({ status }) => status === 302)).toHaveLength(1);
  });

  test("are over after half an hour", async () => {
    const [email, browser] = [newAddress(), site.browser()];
    const token = await browser.tokenFor(email);
    const [{ left }] = await sql<[{ left: number }]>`select extract(epoch from max(expires_at) - now())::int as left from account_proofs where position(${email} in value) > 0`;
    expect(left).toBeGreaterThan(29 * 60);
    expect(left).toBeLessThanOrEqual(30 * 60);
    await sql`update account_proofs set expires_at = now() - interval '1 second' where position(${email} in value) > 0`;
    expect(await (await browser.open(token)).text()).toContain("This link is used up");
    expect(await accountsWith(email)).toEqual([]);
  });

  test("stand in the database only as a hash", async () => {
    const [email, browser] = [newAddress(), site.browser()];
    const token = await browser.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up");
    const [{ all }] = await sql<[{ all: string }]>`select string_agg(p::text, ' ') as all from account_proofs p`;
    expect(all).toContain(email);
    expect(all).not.toContain(token);
    expect(all).not.toContain(PASSWORD);
    expect(all).not.toContain(decodeURIComponent(browser.cookies.get("goodplay.asked")!).split(".")[0]!);
  });

  test("aren't used up by a program that looks at them ahead of the person", async () => {
    const [email, browser, program] = [newAddress(), site.browser(), site.browser()];
    const token = await browser.tokenFor(email);
    // A browser doesn't even send what stands after the "#". This one looks with it, in every way that it could.
    for (const path of ["/sign-in/mail", `/sign-in/mail?token=${token}`, `/sign-in/mail?${token}`]) await program.get(path);
    // One that runs the scripts of the page opens it as well, and is asked to press a button.
    expect(await (await program.open(token)).text()).toContain(email);
    expect(program.cookies.has("goodplay.session_token")).toBe(false);
    expect((await browser.open(token)).status).toBe(302);
  });

  test("open in another browser after a press of a button", async () => {
    const [email, browser, phone] = [newAddress(), site.browser(), site.browser()];
    const token = await browser.tokenFor(email);
    expect((await phone.open(token, { sure: "" })).status).toBe(302);
    expect(await accountsWith(email)).toEqual([await phone.account()]);
    expect(await browser.account()).toBeNull();
  });

  test("for adding an address work only for whoever asked", async () => {
    const [email, steam, other] = [newAddress(), site.browser(), site.browser()];
    await steam.comeWith("steam", { id: newNumber() });
    const token = await steam.tokenFor(email, { do: "address" }, "/account");
    await other.comeWith("steam", { id: newNumber() });
    for (const browser of [other, site.browser()]) expect(await (await browser.open(token, { sure: "" })).text()).toContain("Sign in first");
    expect(await accountsWith(email)).toEqual([]);
    expect((await steam.open(token)).status).toBe(302);
  });
});

describe("a new password", () => {
  test("comes by mail, ends all other sessions, and the old one is over", async () => {
    const [email, first, second] = [newAddress(), site.browser(), site.browser()];
    await first.open(await first.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up"));
    await second.press("/sign-in", { do: "password", email, password: PASSWORD });
    const id = await first.account();
    expect(await second.account()).toBe(id);

    const third = site.browser();
    const token = await third.tokenFor(email, { do: "forgot" });
    expect(await (await third.open(token)).text()).toContain("Choose a password");
    expect(await (await third.open(token, { password: "short" })).text()).toContain("Choose a password");
    expect((await third.open(token, { password: "a new and better password" })).status).toBe(302);
    expect([await first.account(), await second.account(), await third.account()]).toEqual([null, null, id]);
    expect((await second.press("/sign-in", { do: "password", email, password: PASSWORD })).status).toBe(200);
    expect((await second.press("/sign-in", { do: "password", email, password: "a new and better password" })).status).toBe(302);
    expect((await site.box.newest(email, 3)).subject).toMatch(/password/i);
  });
});

describe("somebody's list", () => {
  test("is only for them, whatever a browser says about whose it is", async () => {
    const [one, other] = [await site.browser().comeByMail(newAddress()), await site.browser().comeByMail(newAddress())];
    const [idOfOne, idOfOther] = [(await one.account())!, (await other.account())!];
    await one.ask({ account: idOfOne, changes: loved(11) });
    expect((await other.ask({ account: idOfOne, changes: loved(12) })).status).toBe(409);
    expect((await other.ask({ account: idOfOne })).status).toBe(409);
    expect(((await (await other.ask()).json()) as ListAnswer).form?.games ?? []).toEqual([]);
    expect((await site.browser().ask({ account: idOfOne })).status).toBe(401);
    const rows = await sql`select account_id as account, game_id as game from account_verdicts where account_id in (${idOfOne}, ${idOfOther})`;
    expect([...rows]).toEqual([{ account: idOfOne, game: 11 }]);
  });

  test("never stands in an address, and nobody on the way may keep it", async () => {
    const browser = await site.browser().comeByMail(newAddress());
    expect((await browser.get("/account/list")).status).toBe(405);
    for (const answer of [await browser.ask(), await browser.get("/account"), await site.browser().get("/sign-in")]) expect(answer.headers.get("cache-control")).toBe("no-store");
  });

  test("a tab from another catalog cannot save its waiting changes here", async () => {
    const browser = await site.browser().comeByMail(newAddress());
    const body = { account: null, since: 0, now: Date.now(), changes: loved(1) };
    expect((await browser.json("/account/list", body, { "x-goodplay-catalog": "previous" })).status).toBe(412);
    expect(await sql`select from account_verdicts where account_id = ${(await browser.account())!}`).toHaveLength(0);
  });

  test("a question that makes no sense, or is far too big, changes nothing", async () => {
    const browser = await site.browser().comeByMail(newAddress());
    for (const body of ["{", "null", "[]", {}, { account: 1 }, { account: null, since: -1, changes: {}, now: 1 }]) expect((await browser.json("/account/list", body)).status).toBe(400);
    expect((await browser.json("/account/list", { account: null, since: 0, now: 1, changes: { ...loved(1), more: "x".repeat(900_000) } })).status).toBe(400);
    expect(await sql`select from account_verdicts where account_id = ${(await browser.account())!}`).toHaveLength(0);
  });

  test.for(["/account/list", "/account/leave"])("a body for %s that goes on and on is dropped, also when nothing says how long it is", async (path) => {
    const browser = await site.browser().comeByMail(newAddress());
    const seen = { megabytes: 0, isDropped: false };
    const body = new ReadableStream<Uint8Array>({
      pull: (controller) => (seen.megabytes < 20 ? ((seen.megabytes += 1), controller.enqueue(new Uint8Array(1_000_000))) : controller.close()),
      cancel: () => void (seen.isDropped = true),
    }, { highWaterMark: 0 });
    const answer = await browser.send(path, { method: "POST", body, headers: { origin: HOME }, duplex: "half" } as RequestInit);
    expect(answer.status).toBe(400);
    expect(seen).toEqual({ megabytes: 1, isDropped: true });
  });
});

describe("leaving", () => {
  test("signing out ends this session, and only this one", async () => {
    const email = newAddress();
    const [one, other] = [await site.browser().comeByMail(email), await site.browser().comeByMail(email)];
    const cookies = new Map(one.cookies);
    expect((await one.leave("out")).status).toBe(204);
    expect(one.cookies.has("goodplay.session_token")).toBe(false);
    // Whoever has kept the cookie has nothing.
    for (const [name, value] of cookies) one.cookies.set(name, value);
    expect(await one.account()).toBeNull();
    expect(await other.account()).not.toBeNull();
  });

  test("signing out everywhere else leaves this session", async () => {
    const email = newAddress();
    const [one, other] = [await site.browser().comeByMail(email), await site.browser().comeByMail(email)];
    await one.press("/account", { do: "elsewhere" });
    expect(await other.account()).toBeNull();
    expect(await one.account()).not.toBeNull();
  });

  test("a page that still shows another account changes and deletes nothing", async () => {
    const browser = await site.browser().comeByMail(newAddress());
    const shown = (await browser.account())!;
    // In another tab.
    await browser.leave("out");
    await browser.comeByMail(newAddress());
    const now = (await browser.account())!;
    await browser.connect("google", { id: newNumber(), email: newAddress(), isConfirmed: true });
    expect((await browser.leave("delete", shown)).status).toBe(409);
    expect((await browser.press("/account", { do: "disconnect", way: "google", account: shown })).headers.get("location")).toBe("/account");
    expect(await sql`select from accounts where id in (${shown}, ${now})`).toHaveLength(2);
    expect(await waysOf(now)).toEqual(["google"]);
    // Nor does it say that an account is gone when nobody is signed in any more.
    expect((await site.browser().leave("delete", shown)).status).toBe(401);
  });

  test("deleting leaves nothing about the person in any table", async () => {
    const [email, person] = [newAddress(), { id: newNumber(), email: newAddress(), isConfirmed: true }];
    const [one, other] = [site.browser(), site.browser()];
    await one.open(await one.tokenFor(email, { do: "password", password: PASSWORD }, "/sign-up"));
    await one.connect("google", person);
    await other.comeByMail(email);
    await one.ask({ changes: { ...loved(21), traits: [{ trait: "weather.storm", leaning: "for", changed: Date.now(), base: 0 }] } });
    // A link that is still on its way.
    const late = await one.tokenFor(email, { do: "password" }, "/account");
    const id = (await one.account())!;
    const has = async () => {
      const tables = await sql<{ name: string }[]>`select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name like 'account%'`;
      const found: string[] = [];
      for (const { name } of tables) if ((await sql`select from ${sql(name)} t where position(${id} in t::text) > 0 or position(${email} in t::text) > 0 or position(${person.id} in t::text) > 0`).length > 0) found.push(name);
      return found.toSorted();
    };
    expect(await has()).toEqual(["account_leanings", "account_lists", "account_proofs", "account_sessions", "account_verdicts", "account_ways", "accounts"]);
    expect((await one.leave("delete")).status).toBe(204);
    expect(await has()).toEqual([]);
    expect([await one.account(), await other.account()]).toEqual([null, null]);
    expect(await (await site.browser().open(late, { sure: "", password: PASSWORD })).text()).toContain("This link is used up");
  });
});

describe("deleting an account that began with Steam", () => {
  test("also takes along the address that somebody was about to add", async () => {
    const [browser, email] = [site.browser(), newAddress("about-to-add")];
    await browser.comeWith("steam", { id: newNumber() });
    const token = await browser.tokenFor(email, { do: "address" }, "/account");
    const isStored = async () => (await sql`select from account_proofs where position(${email} in value) > 0`).length > 0;
    expect(await isStored()).toBe(true);
    expect((await browser.leave("delete")).status).toBe(204);
    expect(await isStored()).toBe(false);
    expect(await (await site.browser().open(token, { sure: "" })).text()).toContain("This link is used up");
  });
});

describe("what is stored about somebody", () => {
  test("from Google, Discord and Steam only the number, and the address", async () => {
    const [google, discord, steam] = [site.browser(), site.browser(), site.browser()];
    await google.comeWith("google", { id: newNumber(), email: newAddress(), isConfirmed: true });
    await discord.comeWith("discord", { id: newNumber(), email: newAddress(), isConfirmed: true });
    await steam.comeWith("steam", { id: newNumber() });
    const [{ all }] = await sql<[{ all: string }]>`
      select (select string_agg(t::text, ' ') from accounts t) || (select string_agg(t::text, ' ') from account_ways t) || (select string_agg(t::text, ' ') from account_sessions t) as all`;
    expect(all).not.toMatch(/made-up name|made-up-name|face\.jpg|0123456789abcdef|Mozilla|203\.0\./i);
    expect(await sql`select from information_schema.columns where table_name in ('accounts', 'account_ways', 'account_sessions') and column_name ~* 'name|image|picture|avatar|ip|agent|access|refresh|scope'`).toHaveLength(0);
  });
});
