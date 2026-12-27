import { turnWord } from "../app/taste/turn-word.ts";
import { dropSteam, importSteam, removeSteam, retrySteam } from "../app/taste/steam-steps.ts";
import { setTimeout as pause } from "node:timers/promises";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { isUnsent, leave } from "../app/account/depart.ts";
import { Sync } from "../app/account/sync.ts";
import { eligibleSteam } from "../core/steam/library.ts";
import { waitsText } from "../app/account/seldom.ts";
import { type Keeper, OwnList } from "../app/taste/list.ts";
import type { SteamChange } from "../app/taste/imported.ts";
import type { Imported } from "../core/taste/imported.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { disconnectSteam } from "../core/accounts/imported.ts";
import { joinAccounts } from "../core/accounts/join.ts";
import { readList, readListQuestion, syncList } from "../core/accounts/list.ts";
import { Turns } from "../core/accounts/turns.ts";
import { type Changes, hasChanges, MOST_AT_ONCE } from "../core/taste/changes.ts";
import { EMPTY_FORM, MOST_GAMES, type Verdict } from "../core/taste/verdicts.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
let accounts = 0;
const newAccount = async (at = "@example.com") => {
  const id = `person-${++accounts}`;
  await sql`insert into accounts (id, email, email_verified) values (${id}, ${id + at}, true)`;
  return id;
};
let me: string;
beforeEach(async () => {
  me = await newAccount();
});

const [CELESTE, HADES, TUNIC] = [{ id: 1, name: "Celeste" }, { id: 2, name: "Hades" }, { id: 3, name: "Tunic" }];

/** A browser's storage, which tells the other tabs. */
class Storage implements Keeper {
  readonly entries = new Map<string, string>();
  readonly tabs = new Set<OwnList>();
  isFull = false;
  of = (tab: OwnList): Keeper => ({
    getItem: (key) => this.entries.get(key) ?? null,
    setItem: (key, value) => {
      if (this.isFull) throw new Error("QuotaExceededError");
      this.entries.set(key, value);
      for (const other of this.tabs) if (other !== tab) other.reread(key);
    },
    removeItem: (key) => {
      this.entries.delete(key);
      for (const other of this.tabs) if (other !== tab) other.reread(key);
    },
  });
  getItem = (key: string) => this.entries.get(key) ?? null;
  setItem = (key: string, value: string) => void this.entries.set(key, value);
  removeItem = (key: string) => void this.entries.delete(key);
}

/** A browser with one tab or more, the account that it is signed in to, and a connection that can be gone. */
class Device {
  readonly storage = new Storage();
  account: string | null = null;
  isOnline = true;
  /** The connection is gone from this question on. */
  breaksAfter = Infinity;
  /** So far its clock is wrong. */
  clock = 0;
  asked = 0;
  importsSteam = true;
  /** Something happens before a change to the games from Steam gets there, or its answer is lost, or the whole of it. */
  steam: { before?: () => unknown; losesAnswer?: boolean; losesQuestion?: boolean } = {};
  readonly tabs: { list: OwnList; sync: Sync }[] = [];

  constructor() {
    this.open();
  }
  /** Opens a tab. */
  open() {
    const list: OwnList = new OwnList(() => this.storage.of(list));
    this.storage.tabs.add(list);
    const sync = new Sync(list, async (question) => {
      this.asked += 1;
      if (!this.isOnline || this.asked > this.breaksAfter) return null;
      if (!this.account) return "signed out";
      // As it goes over the line.
      const read = readListQuestion(JSON.parse(JSON.stringify({ ...question, now: question.now + this.clock })));
      if (!read) throw new Error("The server would have refused this.");
      if (read.account !== null && read.account !== this.account) return "another account";
      if (!read.steam?.games) return syncList(sql, this.account, read, this.importsSteam);
      if (this.steam.losesQuestion) return null;
      const { before } = this.steam;
      delete this.steam.before;
      await before?.();
      const answer = await syncList(sql, this.account, read, this.importsSteam);
      return this.steam.losesAnswer ? null : answer;
    });
    this.tabs.push({ list, sync });
    return { list, sync };
  }
  get list() {
    return this.tabs[0]!.list;
  }
  sync = () => this.tabs[0]!.sync.now();
  async signIn(account: string) {
    this.account = account;
    this.list.join();
    return this.sync();
  }
  says = () => said(this.list.state.form);
  /** An older version could forget the whole list. This is what it left in a browser that didn't reach the account any more. */
  forgotLongAgo() {
    const { link } = this.list.state;
    if (link?.is !== "in") throw new Error("Not signed in.");
    this.storage.removeItem("goodplay.taste");
    this.storage.setItem("goodplay.account", JSON.stringify({ ...link, waiting: { forget: { changed: Date.now(), base: link.revision }, games: [], traits: [] } }));
    for (const { list } of this.tabs) list.reread(null);
  }
}
const said = (form: { games: { id: number; verdict: Verdict }[] }) => Object.fromEntries(form.games.map(({ id, verdict }) => [id, verdict]));
const stored = async (account = me) => said(await readList(sql, account));
/** Longer than a question takes on its way. Between two people's steps there is always more. */
const later = () => pause(25);
/** All of them hear the news. */
const settle = async (...devices: Device[]) => {
  for (let round = 0; round < 2; round++) for (const device of devices) await device.sync();
};

describe("without an account", () => {
  test("nothing is ever asked of the server", async () => {
    const guest = new Device();
    guest.list.say(CELESTE, "loved");
    guest.list.undo();
    guest.list.say(CELESTE, "loved");
    await guest.sync();
    expect(guest.asked).toBe(0);
    expect([...guest.storage.entries.keys()]).toEqual(["goodplay.taste"]);
  });
});

describe("signing up", () => {
  test("takes the list along, in its order and with what was corrected", async () => {
    const device = new Device();
    device.list.say(CELESTE, "loved");
    device.list.say(HADES, "no");
    turnWord({ key: "weather.storm", text: "storms" }, device.list);
    const before = device.list.state.form;
    expect(await device.signIn(me)).toBe(true);
    expect(device.list.state.step).toMatchObject({ says: "Your 2 games are in your account now", undone: true });
    const kept = await readList(sql, me);
    expect(kept.games).toEqual(before.games.map(({ id, verdict, at }) => ({ id, verdict, at })));
    expect(kept.traits).toEqual({ "weather.storm": "either" });
    expect(device.list.state.form.games.map(({ name }) => name)).toEqual(["Celeste", "Hades"]);
    expect(device.list.state.link).toMatchObject({ is: "in", account: me });
  });

  test("with an empty list says nothing", async () => {
    const device = new Device();
    await device.signIn(me);
    expect(device.list.state).toMatchObject({ step: null, form: EMPTY_FORM });
  });
});

describe("signing in on a device that has a list", () => {
  test("joins both, and of two words about one game the later one counts, on either side", async () => {
    const [first, second] = [new Device(), new Device()];
    first.list.say(CELESTE, "no");
    second.list.say(HADES, "fine");
    await later();
    second.list.say(CELESTE, "loved");
    first.list.say(HADES, "loved");
    first.list.say(TUNIC, "want");
    await first.signIn(me);
    await second.signIn(me);
    await settle(first, second);
    const joined = { 1: "loved", 2: "loved", 3: "want" };
    expect([first.says(), second.says(), await stored()]).toEqual([joined, joined, joined]);
    expect(second.list.state.step?.says).toBe("Added 1 game from this browser");
  });

  test("knows which word is newer when its clock is wrong", async () => {
    const [first, late, early] = [new Device(), new Device(), new Device()];
    first.list.say(CELESTE, "no");
    first.list.say(HADES, "no");
    await first.signIn(me);
    await later();
    const hour = 3600_000;
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - hour });
    try {
      // An hour behind, and still the later word.
      late.storage.entries.set("goodplay.taste", JSON.stringify({ ...EMPTY_FORM, games: [{ id: 1, verdict: "loved", at: Date.now() }] }));
      late.open();
      late.tabs.shift();
      await late.signIn(me);
    } finally {
      vi.useRealTimers();
    }
    // An hour ahead, and said two hours ago.
    const at = Date.now() - 2 * hour;
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + hour });
    try {
      early.storage.entries.set("goodplay.taste", JSON.stringify({ ...EMPTY_FORM, games: [{ id: 2, verdict: "loved", at: at + hour }] }));
      early.open();
      early.tabs.shift();
      await early.signIn(me);
    } finally {
      vi.useRealTimers();
    }
    await settle(first);
    expect(first.says()).toEqual({ 1: "loved", 2: "no" });
  });

  test("can be taken back, and then nothing of this browser is in the account", async () => {
    const [first, second] = [new Device(), new Device()];
    first.list.say(CELESTE, "loved");
    await first.signIn(me);
    second.list.say(CELESTE, "no");
    second.list.say(HADES, "loved");
    await second.signIn(me);
    second.list.undo();
    await settle(second, first);
    expect([first.says(), second.says(), await stored()]).toEqual([{ 1: "loved" }, { 1: "loved" }, { 1: "loved" }]);
  });

  test("that has the same list already changes nothing and says nothing", async () => {
    const [first, second] = [new Device(), new Device()];
    first.list.say(CELESTE, "loved");
    second.storage.entries.set("goodplay.taste", first.storage.entries.get("goodplay.taste")!);
    await first.signIn(me);
    const [{ revision }] = await sql<[{ revision: number }]>`select revision from account_lists where account_id = ${me}`;
    await second.signIn(me);
    expect(second.list.state.step).toBeNull();
    expect(await sql`select revision from account_lists where account_id = ${me}`).toEqual([{ revision }]);
  });
});

describe("a long list", () => {
  /** A browser in which somebody has said something about so many games. */
  function withGames(count: number, from = 1) {
    const [device, at] = [new Device(), Date.now() - 1e7];
    const games = Array.from({ length: count }, (_, index) => ({ id: from + index, name: `Game ${from + index}`, verdict: "loved", at: at + index }));
    device.storage.entries.set("goodplay.taste", JSON.stringify({ ...EMPTY_FORM, games }));
    device.open();
    device.tabs.shift();
    return device;
  }

  test("goes into the account in parts, and all of it arrives in one go", async () => {
    const device = withGames(MOST_GAMES);
    turnWord({ key: "weather.storm", text: "storms" }, device.list);
    expect(await device.signIn(me)).toBe(true);
    expect(device.asked).toBeGreaterThanOrEqual(MOST_GAMES / MOST_AT_ONCE);
    expect(device.list.state.form.games).toHaveLength(MOST_GAMES);
    const kept = await readList(sql, me);
    expect(kept.games).toHaveLength(MOST_GAMES);
    expect(kept.traits).toEqual({ "weather.storm": "either" });
  });

  test("goes on where it was when the connection breaks in between", async () => {
    const [device, count] = [withGames(3 * MOST_AT_ONCE), async () => Object.keys(await stored()).length];
    device.account = me;
    device.list.join();
    device.breaksAfter = 3;
    expect(await device.sync()).toBe(false);
    expect(await count()).toBe(2 * MOST_AT_ONCE);
    device.breaksAfter = Infinity;
    expect(await device.sync()).toBe(true);
    expect(await count()).toBe(3 * MOST_AT_ONCE);
  });

  test("that was forgotten here before, and got a new word since, ends the same on both", async () => {
    const [device, other] = [withGames(3 * MOST_AT_ONCE), new Device()];
    await device.signIn(me);
    await other.signIn(me);
    device.isOnline = false;
    device.forgotLongAgo();
    await later();
    device.list.say(HADES, "no");
    device.isOnline = true;
    await settle(device, other);
    expect([device.says(), other.says(), await stored()]).toEqual([{ 2: "no" }, { 2: "no" }, { 2: "no" }]);
  });

  test("fits into what a browser sends for a page that is being closed", async () => {
    const device = withGames(MOST_GAMES);
    let longest = 0;
    const sync = new Sync(device.list, async (question) => {
      longest = Math.max(longest, JSON.stringify(question).length);
      return syncList(sql, me, question);
    });
    device.list.join();
    await sync.now(true);
    expect(longest).toBeGreaterThan(30_000);
    expect(longest).toBeLessThan(64 * 1024);
  });
});

describe("a question", () => {
  const word = (id: number, more = {}) => ({ id, verdict: "loved", at: 5, changed: 5, base: 0, ...more });
  const trait = (leaning: string, more = {}) => ({ trait: "weather.storm", leaning, changed: 5, base: 0, ...more });
  const asked = (changes: object, more = {}) => readListQuestion({ account: null, since: 0, now: Date.now(), changes, ...more });

  test("that says two things about the same game or trait means the last one", async () => {
    const question = asked({ games: [word(1), word(2), word(1, { verdict: "no" })], traits: [trait("for"), trait("against")] })!;
    await syncList(sql, me, question);
    const { games, traits } = await readList(sql, me);
    expect([said({ games }), traits]).toEqual([{ 1: "no", 2: "loved" }, { "weather.storm": "against" }]);
  });

  test("with a number that no list can have is none", async () => {
    for (const since of [2 ** 31, 1e300, -1, 0.5, "1", null]) expect(asked({}, { since })).toBeNull();
    // What came before such a number counts, and the word with it doesn't.
    const question = asked({ forget: { changed: 5, base: 2 ** 31 }, games: [word(1, { base: 2 ** 31 }), word(2, { base: 2 ** 31 - 1 })], traits: [trait("for", { base: 1e300 })] }, { since: 2 ** 31 - 1 })!;
    expect(question.changes).toEqual({ forget: null, states: [], games: [word(2, { base: 2 ** 31 - 1 })], traits: [] } as unknown as Changes);
    await syncList(sql, me, question);
    expect(await stored()).toEqual({ 2: "loved" });
  });

  test("has no more words in it than go in one", () => {
    const words = (count: number) => Array.from({ length: count }, (_, index) => word(index + 1));
    expect(asked({ games: words(MOST_AT_ONCE) })).not.toBeNull();
    expect(asked({ games: words(MOST_AT_ONCE + 1) })).toBeNull();
    expect(asked({ games: words(MOST_AT_ONCE), traits: [trait("for")] })).toBeNull();
  });
});

describe("lists take turns", () => {
  test("one at a time for each account, and only so many at a time altogether", async () => {
    const [turns, running] = [new Turns(2), [] as string[]];
    let [most, mostOfOne] = [0, 0];
    const work = (account: string) => turns.take(account, async () => {
      running.push(account);
      most = Math.max(most, running.length);
      mostOfOne = Math.max(mostOfOne, running.filter((one) => one === account).length);
      await pause(2);
      running.splice(running.indexOf(account), 1);
      return account;
    });
    const all = ["a", "a", "a", "a", "b", "c", "b", "a", "c"];
    expect(await Promise.all(all.map(work))).toEqual(all);
    expect([most, mostOfOne]).toEqual([2, 1]);
  });

  test("and an account that sends far too much is refused, while another one still gets its turn", async () => {
    const turns = new Turns(1);
    let letGo = () => {};
    const held = new Promise<void>((resolve) => (letGo = resolve));
    const first = turns.take("a", () => held);
    const more = Array.from({ length: 12 }, () => turns.take("a", async () => "done"));
    const other = turns.take("b", async () => "done");
    letGo();
    await first;
    expect(await other).toBe("done");
    const answers = await Promise.all(more);
    expect(answers.filter((answer) => answer === "done")).toHaveLength(10);
    expect(answers.filter((answer) => answer === null)).toHaveLength(2);
  });

  test("also after one of them has failed", async () => {
    const turns = new Turns(1);
    await expect(turns.take("a", () => Promise.reject(new Error("Broken.")))).rejects.toThrow("Broken.");
    expect(await turns.take("a", async () => "done")).toBe("done");
  });
});

describe("two devices", () => {
  let [phone, computer] = [new Device(), new Device()];
  beforeEach(async () => {
    [phone, computer] = [new Device(), new Device()];
    phone.list.say(CELESTE, "loved");
    await phone.signIn(me);
    await computer.signIn(me);
  });

  test("show the same after every change, also after taking a word back", async () => {
    computer.list.say(HADES, "fine");
    await settle(computer, phone);
    expect(phone.says()).toEqual({ 1: "loved", 2: "fine" });
    phone.list.say(CELESTE, null);
    await settle(phone, computer);
    expect([computer.says(), await stored()]).toEqual([{ 2: "fine" }, { 2: "fine" }]);
  });

  test("nothing is lost without a connection, and it arrives in the end, also after the page was closed", async () => {
    phone.isOnline = false;
    phone.list.say(HADES, "loved");
    phone.list.say(CELESTE, "no");
    expect(await phone.sync()).toBe(false);
    computer.list.say(TUNIC, "want");
    await computer.sync();
    // Another page on the same phone, which knows only what the storage has.
    phone.storage.tabs.clear();
    const { list, sync } = phone.open();
    expect(hasChanges((list.state.link as { waiting: Parameters<typeof hasChanges>[0] }).waiting)).toBe(true);
    phone.isOnline = true;
    expect(await sync.now()).toBe(true);
    await computer.sync();
    const all = { 1: "no", 2: "loved", 3: "want" };
    expect([said(list.state.form), computer.says(), await stored()]).toEqual([all, all, all]);
  });

  test("the later word counts when both change the same game without knowing of each other", async () => {
    phone.isOnline = false;
    phone.list.say(CELESTE, "fine");
    await later();
    computer.list.say(CELESTE, "no");
    await computer.sync();
    phone.isOnline = true;
    await settle(phone, computer);
    expect([phone.says(), computer.says()]).toEqual([{ 1: "no" }, { 1: "no" }]);
  });

  test("a clock that is hours off decides nothing", async () => {
    // The computer believes that it is yesterday, and the phone that it is tomorrow.
    phone.clock = 24 * 3600_000;
    computer.clock = -24 * 3600_000;
    phone.list.say(CELESTE, "fine");
    await settle(phone, computer);
    computer.list.say(CELESTE, "no");
    await settle(computer, phone);
    expect([phone.says(), await stored()]).toEqual([{ 1: "no" }, { 1: "no" }]);
  });

  test("the same change sent twice counts once", async () => {
    computer.list.say(HADES, "loved");
    const { link } = computer.list.state;
    if (link?.is !== "in") throw new Error("Not signed in.");
    const question = { account: me, since: link.revision, changes: link.waiting, now: Date.now() };
    const [first, second] = [await syncList(sql, me, question), await syncList(sql, me, question)];
    expect(second.revision).toBe(first.revision);
    // It has missed the answer to the first one, so it gets the whole list.
    expect(said(second.form as never)).toEqual({ 1: "loved", 2: "loved" });
  });

  test("undo takes back one's own step and leaves what the other device did", async () => {
    phone.list.say(HADES, "no");
    await phone.sync();
    computer.list.say(TUNIC, "want");
    await settle(computer, phone);
    phone.list.undo();
    await settle(phone, computer);
    expect([phone.says(), computer.says()]).toEqual([{ 1: "loved", 3: "want" }, { 1: "loved", 3: "want" }]);
    // The other device has said something else about the same game since. That stays.
    phone.list.say(HADES, "no");
    await settle(phone, computer);
    computer.list.say(HADES, "loved");
    await settle(computer, phone);
    phone.list.undo();
    await settle(phone, computer);
    expect(computer.says()).toMatchObject({ 2: "loved" });
  });

  test("that everything was forgotten counts on both, also for what the other one says late", async () => {
    computer.isOnline = false;
    computer.list.say(HADES, "loved");
    await later();
    phone.forgotLongAgo();
    await phone.sync();
    computer.isOnline = true;
    await settle(computer, phone);
    expect([phone.says(), computer.says(), await stored()]).toEqual([{}, {}, {}]);
  });

  test("the list of a browser that comes later isn't meant by that", async () => {
    const tablet = new Device();
    tablet.list.say(HADES, "loved");
    tablet.list.say(TUNIC, "want");
    await later();
    phone.forgotLongAgo();
    await phone.sync();
    await tablet.signIn(me);
    await settle(tablet, phone);
    expect([tablet.says(), phone.says(), await stored()]).toEqual([{ 2: "loved", 3: "want" }, { 2: "loved", 3: "want" }, { 2: "loved", 3: "want" }]);
  });

  test("a word said after everything was forgotten stays", async () => {
    phone.forgotLongAgo();
    await settle(phone, computer);
    computer.list.say(TUNIC, "loved");
    await settle(computer, phone);
    expect([phone.says(), await stored()]).toEqual([{ 3: "loved" }, { 3: "loved" }]);
  });

  test("with nothing new ask one short question each", async () => {
    await settle(phone, computer);
    const before = phone.asked;
    await phone.sync();
    expect(phone.asked).toBe(before + 1);
    const { link } = phone.list.state;
    if (link?.is !== "in") throw new Error("Not signed in.");
    expect(await syncList(sql, me, { account: me, since: link.revision, changes: { forget: null, states: [], games: [], traits: [] }, now: 1 })).toEqual({ account: me, revision: link.revision, now: expect.any(Number), states: true });
  });

  test("changing many things at once on both ends the same", async () => {
    let seed = 7;
    const random = (below: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % below;
    const verdicts: (Verdict | null)[] = ["loved", "fine", "no", "want", null];
    for (let round = 0; round < 60; round++) {
      const device = random(2) ? phone : computer;
      device.isOnline = random(3) > 0;
      const what = random(12);
      if (what === 0) device.list.undo();
      else if (what === 1 && round % 20 === 1) device.forgotLongAgo();
      else device.list.say({ id: 1 + random(9), name: "x" }, verdicts[random(5)]!);
      if (random(2)) await device.sync();
    }
    phone.isOnline = computer.isOnline = true;
    await settle(phone, computer);
    expect(phone.says()).toEqual(computer.says());
    expect(await stored()).toEqual(phone.says());
  });
});

describe("two tabs at once", () => {
  test("say something in the same moment, and both words are there", async () => {
    const device = new Device();
    const other = device.open();
    await device.signIn(me);
    device.list.say(CELESTE, "loved");
    other.list.say(HADES, "no");
    await Promise.all([device.sync(), other.sync.now()]);
    await Promise.all([device.sync(), other.sync.now()]);
    const both = { 1: "loved", 2: "no" };
    expect([device.says(), said(other.list.state.form), await stored()]).toEqual([both, both, both]);
  });

  test("a word that is said while the question is on its way isn't lost", async () => {
    const device = new Device();
    device.list.say(CELESTE, "loved");
    device.account = me;
    device.list.join();
    const running = device.sync();
    device.list.say(HADES, "fine");
    device.list.say(CELESTE, "no");
    await running;
    await device.sync();
    expect([device.says(), await stored()]).toEqual([{ 1: "no", 2: "fine" }, { 1: "no", 2: "fine" }]);
  });

  test("what one of them did isn't there to take back once somebody else is signed in", async () => {
    const [device, next] = [new Device(), await newAccount()];
    const other = device.open();
    device.list.say(CELESTE, "loved");
    await device.signIn(me);
    other.list.say(CELESTE, "no");
    await device.sync();
    device.account = null;
    leave(device.list, "out");
    await device.signIn(next);
    other.list.undo();
    await device.sync();
    expect([device.says(), said(other.list.state.form), await stored(next)]).toEqual([{}, {}, {}]);
  });

  test.each(["signed out", "another account"] as const)("a late %s belongs only to the sign-in that asked", async (reply) => {
    for (const next of [await newAccount(), me]) {
      const device = new Device();
      await device.signIn(me);
      const other = device.open();
      const delayed = Promise.withResolvers<typeof reply>();
      const poll = new Sync(other.list, () => delayed.promise).now();
      leave(device.list, "out");
      await device.signIn(next);
      device.list.say(HADES, "loved");
      delayed.resolve(reply);
      await poll;
      expect(other.list.state.link).toMatchObject({ is: "in", account: next });
      await device.sync();
      expect([device.says(), await stored(next)]).toEqual([{ 2: "loved" }, { 2: "loved" }]);
    }
  });

  test("an earlier join cannot take the next one's games", async () => {
    const device = new Device();
    device.list.join();
    const other = device.open();
    const delayed = Promise.withResolvers<Awaited<ReturnType<typeof syncList>>>();
    const poll = new Sync(other.list, () => delayed.promise).now();
    leave(device.list, "out");
    device.list.join();
    device.list.say(HADES, "loved");
    delayed.resolve(await syncList(sql, me, { account: null, since: 0, changes: { games: [], states: [], traits: [], forget: null }, now: Date.now() }));
    await poll;
    expect(device.list.state.link?.is).toBe("joining");
    const next = await newAccount();
    await device.signIn(next);
    expect([await stored(), await stored(next)]).toEqual([{}, { 2: "loved" }]);
  });

  test("a word during sign-out waits for the next sign-in", async () => {
    const device = new Device();
    await device.signIn(me);
    device.open().list.say(HADES, "loved");
    leave(device.list, "out");
    expect(device.says()).toEqual({});
    await device.signIn(me);
    expect([device.says(), await stored()]).toEqual([{ 2: "loved" }, { 2: "loved" }]);
  });

  test("signing out in one leaves nothing in the other", async () => {
    const device = new Device();
    const other = device.open();
    device.list.say(CELESTE, "loved");
    await device.signIn(me);
    device.account = null;
    leave(device.list, "out");
    expect(said(other.list.state.form)).toEqual({});
    expect(other.list.state.link).toBeNull();
    expect([...device.storage.entries.keys()]).toEqual([]);
    expect(await stored()).toEqual({ 1: "loved" });
  });
});

describe("a session that ended somewhere else", () => {
  test("hides the list, says so, and keeps what the account hadn't heard until they are back", async () => {
    const device = new Device();
    device.list.say(CELESTE, "loved");
    await device.signIn(me);
    device.isOnline = false;
    device.list.say(HADES, "loved");
    await device.sync();
    device.isOnline = true;
    device.account = null;
    await device.sync();
    expect(device.says()).toEqual({});
    expect(device.list.state).toMatchObject({ link: { is: "ended" }, step: { goesOn: { to: "/sign-in" } } });
    await device.signIn(me);
    expect([device.says(), await stored()]).toEqual([{ 1: "loved", 2: "loved" }, { 1: "loved", 2: "loved" }]);
  });

  test("signing out after that keeps it as well, and deleting doesn't", async () => {
    const device = new Device();
    await device.signIn(me);
    device.isOnline = false;
    device.list.say(HADES, "loved");
    device.isOnline = true;
    device.account = null;
    await device.sync();
    leave(device.list, "out");
    expect(device.list.state.step!.says).toContain("Your last changes follow");
    await device.signIn(me);
    expect([device.says(), await stored()]).toEqual([{ 2: "loved" }, { 2: "loved" }]);
    leave(device.list, "delete");
    expect([...device.storage.entries.keys()]).toEqual([]);
  });

  test("somebody else who signs in then gets nothing of it", async () => {
    const [device, other] = [new Device(), await newAccount()];
    device.list.say(CELESTE, "loved");
    await device.signIn(me);
    device.isOnline = false;
    device.list.say(HADES, "loved");
    await device.sync();
    device.isOnline = true;
    device.account = null;
    await device.sync();
    await device.signIn(other);
    expect([device.says(), await stored(other)]).toEqual([{}, {}]);
  });

  test("a cookie of another account never mixes the two lists", async () => {
    const [device, other] = [new Device(), await newAccount()];
    device.list.say(CELESTE, "loved");
    await device.signIn(me);
    device.account = other;
    device.list.say(HADES, "loved");
    await device.sync();
    expect([device.says(), await stored(other)]).toEqual([{}, {}]);
    expect(await stored()).toEqual({ 1: "loved" });
  });
});

describe("two accounts of one person that became one", () => {
  /** A device that is signed in to an account without an address, and has said something that the account doesn't know. */
  async function withUnsent() {
    const [device, steam] = [new Device(), await newAccount("@no-address.invalid")];
    await device.signIn(steam);
    device.isOnline = false;
    device.list.say(HADES, "loved");
    await device.sync();
    device.isOnline = true;
    return { device, steam };
  }

  test("keep what a device had said before that and couldn't send", async () => {
    const { device, steam } = await withUnsent();
    expect(await joinAccounts(sql, steam, me)).toBe(me);
    device.account = null;
    await device.sync();
    expect(device.says()).toEqual({});
    await device.signIn(me);
    expect([device.says(), await stored()]).toEqual([{ 2: "loved" }, { 2: "loved" }]);
  });

  test("also in the browser where it happens", async () => {
    const { device, steam } = await withUnsent();
    await joinAccounts(sql, me, steam);
    device.account = me;
    await device.sync();
    expect([device.says(), await stored()]).toEqual([{ 2: "loved" }, { 2: "loved" }]);
  });

  test("and forgetting the one list doesn't take the other one along", async () => {
    const [other, { device, steam }] = [new Device(), await withUnsent()];
    await other.signIn(me);
    other.list.say(CELESTE, "loved");
    await other.sync();
    await later();
    device.isOnline = false;
    device.forgotLongAgo();
    device.isOnline = true;
    await joinAccounts(sql, steam, me);
    device.account = me;
    await settle(device, other);
    expect([device.says(), other.says(), await stored()]).toEqual([{ 1: "loved" }, { 1: "loved" }, { 1: "loved" }]);
  });

  test("and the later word counts, whatever number the list had before", async () => {
    const [{ device, steam }, other] = [await withUnsent(), new Device()];
    await sql`update account_lists set revision = 50 where account_id = ${steam}`;
    await later();
    await other.signIn(me);
    other.list.say(HADES, "no");
    await other.sync();
    await joinAccounts(sql, steam, me);
    device.account = me;
    await settle(device, other);
    expect([device.says(), other.says(), await stored()]).toEqual([{ 2: "no" }, { 2: "no" }, { 2: "no" }]);
  });
});

describe("a browser that keeps nothing", () => {
  test("still has the list of the account, and doesn't say that it would be lost", async () => {
    const [device, other] = [new Device(), new Device()];
    other.list.say(CELESTE, "loved");
    await other.signIn(me);
    device.storage.isFull = true;
    device.list.say(HADES, "fine");
    expect(device.list.state.lost).toBe(true);
    await device.signIn(me);
    expect(device.says()).toEqual({ 1: "loved", 2: "fine" });
    expect(device.list.state.lost).toBe(false);
  });
});

describe("the tables", () => {
  test("stay as they are when the catalog is rebuilt", async () => {
    const device = new Device();
    device.list.say(CELESTE, "loved");
    await device.signIn(me);
    const all = async () => (await sql<[{ all: string }]>`select md5((select string_agg(t::text, '|' order by t::text) from account_verdicts t) || (select string_agg(t::text, '|' order by t::text) from accounts t) || (select string_agg(t::text, '|' order by t::text) from account_lists t)) as all`)[0].all;
    const before = await all();
    await rebuildAll(sql);
    expect(await all()).toBe(before);
  });

  test("refer to nothing in the catalog, so that emptying it can't take them along", async () => {
    expect(await sql`
      select conname from pg_constraint where contype = 'f' and (conrelid::regclass::text like 'account%') <> (confrelid::regclass::text like 'account%')`).toHaveLength(0);
  });

  test("hold no more games for one person than a browser does", async () => {
    const at = Date.now() - 1e7;
    const games = Array.from({ length: MOST_GAMES }, (_, index) => ({ id: index + 1, verdict: "fine" as const, at: at + index, changed: at + index, base: 0 }));
    await syncList(sql, me, { account: null, since: 0, changes: { forget: null, states: [], games, traits: [] }, now: Date.now() });
    const more = Array.from({ length: 10 }, (_, index) => ({ id: 90_000 + index, verdict: "loved" as const, at: at + 6000 + index, changed: at + 6000 + index, base: 1 }));
    const { form } = await syncList(sql, me, { account: me, since: 0, changes: { forget: null, states: [], games: more, traits: [] }, now: Date.now() });
    expect(form!.games).toHaveLength(MOST_GAMES);
    expect(form!.games.at(-1)).toMatchObject({ id: 90_009 });
    expect(form!.games[0]).toMatchObject({ id: 11 });
  });
});

const libraryOf = async (account = me) => (await sql<{ games: unknown; revision: number }[]>`select steam_games as games, steam_revision as revision from account_lists where account_id = ${account}`)[0];

describe("From Steam", () => {
  beforeAll(() => loadMadeUpCatalog(sql), 60_000);
  async function twoDevices() {
    const a = new Device();
    const b = new Device();
    importSteam(a.list, [[1, 120, 10]]);
    await a.signIn(me);
    await b.signIn(me);
    return { a, b };
  }

  test.each(["another account", "the same account"])("delayed storage event after signing in to %s cannot transfer Undo", async (who) => {
    const { a } = await twoDevices();
    removeSteam(a.list);
    await a.sync();
    const step = a.list.state.step!.number;
    a.storage.tabs.delete(a.list); // the event has not arrived
    const next = a.open();
    leave(next.list, "out");
    a.account = who === "another account" ? await newAccount() : me;
    next.list.join();
    await next.sync.now();
    a.list.undo(step);
    next.list.reread(null);
    await next.sync.now();
    expect(next.list.state.steam.games).toEqual([]);
    expect(await sql`select from account_lists where steam_games <> '[]' and account_id = ${a.account}`).toHaveLength(0);
  });

  test("Undo waits for the account on the server and never publishes to a different session", async () => {
    const { a } = await twoDevices();
    removeSteam(a.list);
    await a.sync();
    a.account = await newAccount();
    a.list.undo();
    expect(a.list.state.steam.games).toEqual([]);
    await a.sync();
    expect(a.list.state.steam.games).toEqual([]);
  });

  test("a stale removal never acknowledges a disconnect with the same empty answer", async () => {
    const { a } = await twoDevices();
    await sql.begin((tx) => disconnectSteam(tx, me));
    removeSteam(a.list);
    await a.sync();
    const note = a.list.state.step;
    a.list.undo();
    await a.sync();
    expect(a.list.state.steam.games).toEqual([]);
    expect(note).toBeNull();
  });

  test("a conflicting removal retires its own notice without undoing an earlier rating", async () => {
    const { a, b } = await twoDevices();
    a.list.say(HADES, "loved");
    await a.sync();
    importSteam(b.list, [[9, 400, 40]]);
    await b.sync();
    removeSteam(a.list);
    const notice = a.list.state.step?.number ?? -1;
    await a.sync();
    const after = a.list.state.step;
    a.list.undo(notice);
    await a.sync();
    expect(await stored()).toEqual({ 2: "loved" });
    expect(after).toBeNull();
    a.list.undo();
    expect(a.says()).toEqual({});
  });

  test("what waited since signing out is there in the same moment as the account's list, so no page takes them for somebody new", async () => {
    const guest = new Device();
    guest.importsSteam = false;
    importSteam(guest.list, [[1, 120, 10]]);
    await guest.signIn(me);
    leave(guest.list, "out");
    const seen: number[] = [];
    guest.list.tell = () => {
      if (guest.list.state.link?.is === "in") seen.push(guest.list.state.steam.change?.games.length ?? 0);
    };
    await guest.signIn(me);
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set([1]));
  });

  test("a tab that sees somebody leave first keeps what waits, whichever entry it reads first", async () => {
    const { a } = await twoDevices();
    a.importsSteam = false;
    importSteam(a.list, [[2, 60, 20]]);
    await a.sync();
    const steam = a.storage.getItem("goodplay.steam")!;
    const other = a.open();
    leave(a.list, "out");
    const waits = a.storage.getItem("goodplay.steam")!;
    // Browsers with a process for each tab bring the two entries one after the other.
    a.storage.of(a.list).setItem("goodplay.steam", steam);
    other.list.reread(null);
    expect(a.storage.getItem("goodplay.steam"), "nobody else puts it away").toBe(steam);
    expect(other.list.state.steam).toEqual({ revision: 0, games: [] });
    a.storage.of(a.list).setItem("goodplay.steam", waits);
    a.importsSteam = true;
    await a.signIn(me);
    expect(a.list.state.steam.change).toMatchObject({ games: [[2, 60, 20]], problem: "off" });
  });

  describe("what waits after signing out", () => {
    const DAY = 24 * 60 * 60 * 1000;
    async function left() {
      const { a, b } = await twoDevices();
      a.importsSteam = false;
      importSteam(a.list, [[2, 60, 20]]);
      await a.sync();
      leave(a.list, "out");
      a.importsSteam = true;
      return { a, b };
    }
    const inDays = (days: number) => vi.setSystemTime(Date.now() + days * DAY);
    beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
    afterEach(() => void vi.useRealTimers());

    test("is still there after 29 days", async () => {
      const { a } = await left();
      inDays(29);
      const next = a.open();
      expect(next.list.state.steam).toEqual({ revision: 0, games: [] });
      await a.signIn(me);
      expect(a.list.state.steam.change?.games).toEqual([[2, 60, 20]]);
    });

    test("is deleted at the next visit after 30 days, without a word, and the guest's own games stay", async () => {
      const { a } = await left();
      importSteam(a.list, [[9, 5, 30]]);
      expect(a.storage.getItem("goodplay.steam")).toContain("[2,60,20]");
      inDays(31);
      const next = a.open();
      expect(next.list.state).toMatchObject({ step: null, steam: { games: [[9, 5, 30]] } });
      expect(a.storage.getItem("goodplay.steam")).not.toContain("[2,60,20]");
      expect(a.storage.getItem("goodplay.steam")).toContain("[9,5,30]");
    });

    test("is deleted then also where an older page signed them out", async () => {
      const { a } = await twoDevices();
      a.importsSteam = false;
      importSteam(a.list, [[2, 60, 20]]);
      await a.sync();
      a.storage.removeItem("goodplay.account");
      expect(a.open().list.state.steam.games).toEqual([]);
      expect(a.storage.getItem("goodplay.steam")).toContain("[2,60,20]");
      inDays(31);
      expect(a.open().list.state.steam.games).toEqual([]);
      expect(a.storage.getItem("goodplay.steam")).toBeNull();
    });
  });

  test.each(["import", "Undo"])("trying a refused %s again adds to what another device has brought since, and replaces nothing", async (what) => {
    const { a, b } = await twoDevices();
    if (what === "Undo") {
      removeSteam(a.list);
      await a.sync();
    }
    a.importsSteam = false;
    if (what === "Undo") a.list.undo(a.list.state.step!.number);
    else importSteam(a.list, [[1, 121, 20], [2, 60, 20]]);
    await a.sync();
    expect(a.list.state.steam.change?.problem).toBe("off");
    await b.sync();
    importSteam(b.list, [[1, 500, 90], [9, 400, 90]]);
    await b.sync();
    // Only a look, as every open page takes it.
    await a.sync();
    a.importsSteam = true;
    retrySteam(a.list);
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[1, 500, 90], [9, 400, 90], ...(what === "Undo" ? [] : [[2, 60, 20]])]);
  });

  describe("after an answer that got lost", () => {
    /** The account has the change, and nobody here knows it. */
    const LOST: Record<string, () => Promise<{ here: Device; b: Device; before: unknown }>> = {
      "a guest's join": async () => {
        const { b } = await twoDevices();
        const here = new Device();
        // One of them can't be brought any more.
        await sql`update catalog set erotic = true where game_id = 9`;
        importSteam(here.list, [[2, 60, 20], [9, 5, 20]]);
        here.steam.losesAnswer = true;
        await here.signIn(me);
        return { here, b, before: [[1, 120, 10]] };
      },
      "an import": async () => {
        const { a, b } = await twoDevices();
        a.steam.losesAnswer = true;
        importSteam(a.list, [[1, 130, 20], [2, 60, 20]]);
        await a.sync();
        return { here: a, b, before: [[1, 120, 10]] };
      },
      "a first import": async () => {
        const [here, b] = [new Device(), new Device()];
        await here.signIn(me);
        await b.signIn(me);
        here.steam.losesAnswer = true;
        importSteam(here.list, [[1, 130, 20]]);
        await here.sync();
        return { here, b, before: [] };
      },
      "an Undo": async () => {
        const { a, b } = await twoDevices();
        removeSteam(a.list);
        await a.sync();
        a.steam.losesAnswer = true;
        a.list.undo(a.list.state.step!.number);
        await a.sync();
        return { here: a, b, before: [] };
      },
    };
    afterEach(() => sql`update catalog set erotic = false where game_id = 9`);

    test.each(Object.keys(LOST).filter((what) => what !== "an Undo"))("%s: “Remove” holds at the first press, with its Undo", async (what) => {
      const { here, b } = await LOST[what]!();
      here.steam = {};
      expect((await libraryOf())!.games).not.toEqual([]);
      removeSteam(here.list);
      expect(await here.sync()).toBe(true);
      expect((await libraryOf())!.games).toEqual([]);
      expect(here.list.state).toMatchObject({ steam: { games: [] }, step: { says: "Removed Steam games", undone: false } });
      await settle(here, b);
      expect(b.list.state.steam.games).toEqual([]);
    });

    test.each(Object.keys(LOST))("%s: “Leave them out” holds at the first press", async (what) => {
      const { here, b, before } = await LOST[what]!();
      here.steam = {};
      expect(here.list.state.steam.change?.problem).toBe("offline");
      expect((await libraryOf())!.games).not.toEqual(before);
      dropSteam(here.list);
      expect(here.list.state.steam.games).toEqual(before);
      expect(await here.sync()).toBe(true);
      await settle(here, b);
      expect((await libraryOf())!.games).toEqual(before);
      expect(b.list.state.steam.games).toEqual(before);
      expect(here.list.state.steam.change).toBeUndefined();
    });

    test("neither takes away what another device has brought since", async () => {
      for (const decide of [removeSteam, dropSteam]) {
        const { here, b } = await LOST["an import"]!();
        here.steam = {};
        await b.sync();
        importSteam(b.list, [[2, 60, 20], [9, 400, 90]]);
        await b.sync();
        decide(here.list);
        await settle(here, b);
        expect((await libraryOf())!.games).toEqual([[9, 400, 90], [2, 60, 20]]);
        expect(here.list.state.steam).toEqual({ revision: here.list.state.steam.revision, games: [[9, 400, 90], [2, 60, 20]] });
        me = await newAccount();
      }
    });

    test("a decision still holds when somebody signs out before the account has heard of it", async () => {
      const { here, b } = await LOST["an import"]!();
      here.steam = { losesQuestion: true };
      removeSteam(here.list);
      await here.sync();
      leave(here.list, "out");
      here.steam = {};
      await here.signIn(me);
      await settle(here, b);
      expect(b.list.state.steam.games).toEqual([]);
    });
  });

  test("the words say what the account really has", async () => {
    const says = (known: Imported[], change: Partial<SteamChange>) => waitsText(known, { is: "import", write: "one", games: [[1, 9, 9]], problem: "off", ...change });
    expect(says([], {})).toBe("1 Steam game isn’t in your account, because imports are off right now.");
    expect(says([[1, 5, 5]], {})).toBe("Your Steam games aren’t updated, because imports are off right now.");
    expect(says([[1, 5, 5]], { is: "join", problem: "changed", games: [[1, 9, 9], [2, 9, 9]] })).toBe("Your Steam games aren’t updated, because your account has changed since.");
    expect(says([[1, 5, 5]], { games: [], problem: "offline" })).toBe("Your Steam games aren’t removed yet, because there was no answer.");
    expect(says([], { is: "undo", problem: "changed" })).toBe("That isn’t undone, because your account has changed since.");
    const { a } = await twoDevices();
    a.importsSteam = false;
    importSteam(a.list, [[1, 121, 20]]);
    await a.sync();
    expect(a.list.state.step?.says).toBe("Your Steam games aren’t updated, because imports are off right now.");
    a.list.say(HADES, "loved");
    leave(a.list, "out");
    expect(a.list.state.step?.says).toBe("You’re signed out. Your last changes follow when you’re back. The Steam games that your account didn’t take wait here for 30 days.");
  });

  test("the part that only few need can't be loaded: ratings still reach the account, and the rest follows on the next look", async () => {
    const { a, b } = await twoDevices();
    vi.doMock("../app/account/seldom.ts", () => {
      throw new Error("No connection");
    });
    try {
      const tab = a.open();
      importSteam(tab.list, [[2, 60, 20]]);
      tab.list.say(HADES, "loved");
      expect(await tab.sync.now()).toBe(false);
      expect(await stored()).toEqual({ 2: "loved" });
      expect(tab.list.state.steam.change).toBeDefined();
      const guest = new Device();
      guest.list.say(CELESTE, "fine");
      expect(await guest.signIn(me)).toBe(false);
      expect(guest.says()).toEqual({ 1: "fine" });
      vi.doUnmock("../app/account/seldom.ts");
      expect(await guest.sync()).toBe(true);
      expect(await stored()).toEqual({ 1: "fine", 2: "loved" });
      expect(await tab.sync.now()).toBe(true);
      await settle(b);
      expect(b.list.state.steam.games).toEqual([[2, 60, 20]]);
    } finally {
      vi.doUnmock("../app/account/seldom.ts");
    }
  });

  test("a guest's new import leaves alone what still waits here for an account", async () => {
    const { a } = await twoDevices();
    a.importsSteam = false;
    importSteam(a.list, [[2, 60, 20]]);
    await a.sync();
    leave(a.list, "out");
    importSteam(a.list, [[9, 5, 30]]);
    removeSteam(a.list);
    a.importsSteam = true;
    await a.signIn(me);
    expect(a.list.state.steam.change?.games).toEqual([[2, 60, 20]]);
  });

  test("a new guest removal in another tab owns its own Undo", () => {
    const a = new Device();
    importSteam(a.list, [[1, 120, 10]]);
    removeSteam(a.list);
    a.storage.tabs.delete(a.list);
    const b = a.open().list;
    importSteam(b, [[2, 60, 20]]);
    removeSteam(b);
    a.list.undo();
    b.reread(null);
    expect(b.state.steam.games).toEqual([]);
  });

  test("a guest joins atomically with a simultaneous refresh and Undo keeps that refresh", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    guest.breaksAfter = 1;
    expect(await guest.signIn(me)).toBe(false);
    importSteam(b.list, [[9, 400, 40]]);
    await b.sync();
    guest.breaksAfter = Infinity;
    expect(await guest.sync()).toBe(true);
    expect(guest.list.state.steam.games).toEqual([[9, 400, 40], [2, 60, 20]]);
    expect(guest.list.state.step?.says).toBe("Added 1 game from this browser");
    guest.list.undo();
    await settle(guest, b);
    expect(b.list.state.steam.games).toEqual([[9, 400, 40]]);
  });

  test("a mixed guest merge gives one notice and one Undo", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    guest.list.say(HADES, "loved");
    importSteam(guest.list, [[9, 200, 30]]);
    await guest.signIn(me);
    expect(guest.list.state.step?.says).toBe("Added 2 games from this browser");
    guest.list.undo();
    await settle(guest, b);
    expect(b.says()).toEqual({});
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test("an old server cannot discard a guest snapshot before an acknowledged merge", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    guest.list.join();
    const old = new Sync(guest.list, (q) => syncList(sql, me, { ...q, steam: undefined }));
    expect(await old.now()).toBe(false);
    const next = guest.open();
    guest.account = me;
    await next.sync.now();
    await b.sync();
    expect(b.list.state.steam.games).toEqual([[1, 120, 10], [2, 60, 20]]);
  });

  test("disconnect followed by refresh keeps the guest copy separate, even after reloading", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    guest.breaksAfter = 1;
    await guest.signIn(me);
    await sql.begin((tx) => disconnectSteam(tx, me));
    await b.sync();
    importSteam(b.list, [[9, 400, 40]]);
    await b.sync();
    guest.breaksAfter = Infinity;
    const reopened = guest.open();
    await reopened.sync.now();
    expect(reopened.list.state.step?.says).toContain("your account has changed since");
    expect(reopened.list.state.steam).toMatchObject({ games: [[9, 400, 40]], change: { games: [[2, 60, 20]] } });
    await b.sync();
    expect(b.list.state.steam.games).toEqual([[9, 400, 40]]);
  });

  test("Undo after a successful removal waits for the server and loses to another refresh", async () => {
    const { a, b } = await twoDevices();
    removeSteam(a.list);
    await settle(a, b);
    const notice = a.list.state.step!.number;
    importSteam(b.list, [[9, 400, 40]]);
    await b.sync();
    a.list.undo(notice);
    expect(a.list.state.steam.games).toEqual([]);
    await a.sync();
    expect(a.list.state.step?.says).toBe("That isn’t undone, because your account has changed since.");
    expect(a.list.state.steam.games).toEqual([[9, 400, 40]]);
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[9, 400, 40]]);
  });

  test("a guest retry cannot restore an intervening removal or disconnect", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    guest.breaksAfter = 1;
    await guest.signIn(me);
    await sql.begin((tx) => disconnectSteam(tx, me));
    guest.breaksAfter = Infinity;
    await settle(guest, b);
    expect(b.list.state.steam.games).toEqual([]);
  });

  test("too many games leave both accounts or the guest and account intact", async () => {
    const other = await newAccount("@no-address.invalid");
    await sql`analyze`;
    await sql`insert into games (id, igdb_id, name, slug, type_id, imported_at) overriding system value
      select n, n, 'Game ' || n, 'game-' || n, 0, now() from generate_series(100001,150000) n`;
    await sql`insert into catalog (game_id,name,sort_name,slug,type_id,release_precision,genre_ids,theme_ids,platform_ids,erotic,popularity,score_state,critic_votes,player_votes)
      select n, 'Game', 'game', 'game-' || n, 0, 'unknown', '{}', '{}', '{}', false, 0, 'none', 0, 0 from generate_series(100001,150000) n`;
    await sql`insert into external_ids (game_id,source,external_id,decision,decided_by,reason,decided_at)
      select n,'steam',n::text,'verified','rule','Made up',now() from generate_series(100001,150000) n`;
    await sql`insert into account_lists (account_id,steam_revision,steam_games)
      values (${me},1,(select jsonb_agg(jsonb_build_array(n,3,4)) from generate_series(100001,150000) n)),
      (${other},1,'[[1,1,1]]')`;
    // A connection that has only seen small lists keeps such a plan for them.
    await sql.begin(async (tx) => {
      await tx`set local plan_cache_mode = force_generic_plan`;
      await tx`set local statement_timeout = '5s'`;
      expect(await eligibleSteam(tx, Array.from({ length: 50_000 }, (_, index) => 100_001 + index))).toHaveProperty("size", 50_000);
    });
    const guest = new Device();
    importSteam(guest.list, [[1, 1, 1]]);
    guest.list.say(HADES, "loved");
    await guest.signIn(me);
    expect(guest.list.state.step?.says).toBe("Added 1 game from this browser. 1 Steam game isn’t in your account.");
    expect(await stored()).toEqual({ 2: "loved" });
    expect(guest.open().list.state.steam).toMatchObject({ change: { games: [[1, 1, 1]], problem: "full" } });
    expect(guest.list.state.steam.games).toHaveLength(50_000);
    await expect(joinAccounts(sql, me, other)).rejects.toThrow("Too many Steam games");
    expect(await sql`select jsonb_array_length(steam_games) as n from account_lists where account_id in (${me},${other}) order by n`).toEqual([{ n: 1 }, { n: 50000 }]);
  });

  test("a guest keeps only catalog numbers, minutes and import times, then takes them to another device", async () => {
    const guest = new Device();
    guest.list.say(HADES, "no");
    const form = guest.list.state.form;
    importSteam(guest.list, [[1, 200, 30], [2, 60, 30]]);
    expect(guest.open().list.state.steam.games).toEqual([[1, 200, 30], [2, 60, 30]]);
    expect(guest.list.state.form).toEqual(form);
    await guest.sync();
    expect(guest.asked).toBe(0);
    expect(await guest.signIn(me)).toBe(true);
    const phone = new Device();
    await phone.signIn(me);
    expect(phone.list.state.steam.games).toEqual([[1, 200, 30], [2, 60, 30]]);
    expect(phone.says()).toEqual({ 2: "no" });
    importSteam(phone.list, [[9, 500, 60], [2, 80, 60]]);
    await settle(phone, guest);
    expect(guest.list.state.steam.games).toEqual([[9, 500, 60], [2, 80, 60]]);
    expect(await stored()).toEqual({ 2: "no" });
    expect(await readList(sql, me)).not.toHaveProperty("steam");
    removeSteam(guest.list);
    await settle(guest, phone);
    expect(phone.list.state.steam.games).toEqual([]);
    guest.list.undo();
    await settle(guest, phone);
    expect(phone.list.state.steam.games).toEqual([[9, 500, 60], [2, 80, 60]]);
    leave(guest.list, "out");
    expect(guest.storage.getItem("goodplay.steam")).toBeNull();
    expect(guest.list.state.steam.games).toEqual([]);
    phone.account = await newAccount();
    await phone.sync();
    expect(phone.list.state.steam.games).toEqual([]);
    await sql`delete from accounts where id = ${me}`;
    expect(await sql`select from account_lists where account_id = ${me}`).toHaveLength(0);
  });

  test("combines guest and joined libraries by import date without adding playtime twice", async () => {
    const a = new Device();
    await a.signIn(me);
    importSteam(a.list, [[1, 500, 20], [2, 55, 20]]);
    await a.sync();
    const b = new Device();
    importSteam(b.list, [[1, 700, 40], [9, 300, 40]]);
    await b.signIn(me);
    await a.sync();
    expect(a.list.state.steam.games).toEqual([[1, 700, 40], [9, 300, 40], [2, 55, 20]]);
    const other = await newAccount("@no-address.invalid");
    const c = new Device();
    importSteam(c.list, [[1, 90, 50], [10, 33, 50]]);
    await c.signIn(other);
    expect(await joinAccounts(sql, me, other)).toBe(me);
    await a.sync();
    expect(a.list.state.steam.games).toEqual([[9, 300, 40], [1, 90, 50], [2, 55, 20], [10, 33, 50]]);
  });

  test("an old offline refresh cannot restore a removed library", async () => {
    const a = new Device();
    const b = new Device();
    importSteam(a.list, [[1, 800, 30]]);
    await a.signIn(me);
    await b.signIn(me);
    removeSteam(a.list);
    await a.sync();
    importSteam(b.list, [[2, 600, 40]]);
    await settle(b, a);
    expect(b.list.state.steam.games).toEqual([]);
    expect(a.list.state.steam.games).toEqual([]);
  });

  const hide = (id: number, hidden = true) => sql`update catalog set erotic = ${hidden} where game_id = ${id}`;

  /** Why the account doesn't take a guest's games. The guest has said something, and so has the account. */
  const REFUSALS: Record<string, (guest: Device, b: Device) => unknown> = {
    "imports are off": (guest) => void (guest.importsSteam = false),
    "your account has changed since": (guest, b) => void (guest.steam.before = async () => {
      for (const minutes of [70, 71]) {
        importSteam(b.list, [[9, minutes, 6]]);
        await b.sync();
      }
    }),
    "there was no answer": (guest) => void (guest.steam.losesQuestion = true),
  };
  describe.each(Object.keys(REFUSALS))("a guest's games that can't join because %s", (why) => {
    async function refused() {
      const { b } = await twoDevices();
      b.list.say(TUNIC, "fine");
      await b.sync();
      const guest = new Device();
      guest.list.say(HADES, "loved");
      importSteam(guest.list, [[2, 60, 20]]);
      REFUSALS[why]!(guest, b);
      await guest.signIn(me);
      return { guest, b };
    }

    test("hold back no opinion, and wait here for a decision", async () => {
      const { guest } = await refused();
      expect(guest.list.state.link).toMatchObject({ is: "in" });
      expect(guest.says()).toEqual({ 2: "loved", 3: "fine" });
      expect(guest.list.state.step?.says).toBe("Added 1 game from this browser. 1 Steam game isn’t in your account.");
      guest.list.say(CELESTE, "no");
      await guest.sync();
      expect(await stored()).toEqual({ 1: "no", 2: "loved", 3: "fine" });
      expect(isUnsent(guest.list)).toBe(false);
      const { known, change } = guest.open().list.state.steam;
      expect(waitsText(known!, change!)).toBe(`1 Steam game isn’t in your account${why === "there was no answer" ? " yet" : ""}, because ${why === "imports are off" ? "imports are off right now" : why}.`);
      dropSteam(guest.list);
      guest.steam = {};
      await guest.sync();
      expect(guest.open().list.state.steam.change).toBeUndefined();
    });

    test("join once somebody asks again, with one Undo", async () => {
      const { guest, b } = await refused();
      const before = (await libraryOf())!.games;
      guest.importsSteam = true;
      guest.steam = {};
      retrySteam(guest.list);
      await guest.sync();
      expect((await libraryOf())!.games).toEqual(expect.arrayContaining([[2, 60, 20]]));
      expect(guest.list.state.step?.says).toBe("Added 1 game from this browser");
      guest.list.undo(guest.list.state.step!.number);
      await settle(guest, b);
      expect((await libraryOf())!.games).toEqual(before);
      expect(await stored()).toEqual({ 2: "loved", 3: "fine" });
    });

    test.each(["signing out", "the session's end"])("are still here for the same account after %s, and for no other", async (how) => {
      const { guest } = await refused();
      guest.steam = {};
      if (how === "signing out") leave(guest.list, "out");
      else {
        guest.account = null;
        await guest.sync();
      }
      expect(guest.list.state.step?.says).toBe(`You’re signed out. ${why === "there was no answer" ? "Your last changes follow when you’re back." : "The Steam games that your account didn’t take wait here for 30 days."}`);
      expect(guest.list.state.steam).toEqual({ revision: 0, games: [] });
      const kept = new Map(guest.storage.entries);

      guest.importsSteam = true;
      await guest.signIn(me);
      retrySteam(guest.list);
      await guest.sync();
      expect((await libraryOf())!.games).toEqual(expect.arrayContaining([[2, 60, 20]]));

      const next = new Device();
      for (const [key, value] of kept) next.storage.entries.set(key, value);
      const tab = next.open();
      const other = await newAccount();
      next.account = other;
      tab.list.join();
      await tab.sync.now();
      expect((await libraryOf(other))?.games ?? []).toEqual([]);
      expect([...next.storage.entries.values()].join()).not.toContain("[2,60,20]");
      expect(tab.list.state.steam.games).toEqual([]);
    });
  });

  test.each(["the guest", "the account"])("a game of %s that left the catalog is dropped and stops nothing", async (whose) => {
    const { b } = await twoDevices();
    importSteam(b.list, [[1, 120, 10], [9, 50, 10]]);
    await b.sync();
    const guest = new Device();
    guest.list.say(HADES, "loved");
    importSteam(guest.list, [[2, 60, 20], [10, 40, 20]]);
    const gone = whose === "the guest" ? 10 : 9;
    await hide(gone);
    try {
      expect(await guest.signIn(me)).toBe(true);
    } finally {
      await hide(gone, false);
    }
    const left = [[1, 120, 10], [2, 60, 20], [9, 50, 10], [10, 40, 20]].filter(([id]) => id !== gone);
    expect((await libraryOf())!.games).toEqual(left);
    expect(guest.list.state.steam).toEqual({ revision: 3, games: left });
    expect(await stored()).toEqual({ 2: "loved" });
  });

  test("a refresh that can't be saved holds back no opinion and leaves the account's games on the page", async () => {
    const { a, b } = await twoDevices();
    a.importsSteam = false;
    importSteam(a.list, [[2, 60, 20]]);
    a.list.say(HADES, "loved");
    await a.sync();
    expect(await stored()).toEqual({ 2: "loved" });
    expect(a.list.state.steam.games).toEqual([[1, 120, 10]]);
    expect(a.list.state.step?.says).toBe("1 Steam game isn’t in your account, because imports are off right now.");
    removeSteam(a.list);
    await settle(a, b);
    expect([a.list.state.steam.games, b.list.state.steam.games]).toEqual([[], []]);
    expect(a.list.state.step?.says).toBe("Removed Steam games");
  });

  test("Undo without an answer says so and brings the games back later", async () => {
    const { a, b } = await twoDevices();
    removeSteam(a.list);
    await a.sync();
    a.steam.losesQuestion = true;
    a.list.undo(a.list.state.step!.number);
    a.list.say(HADES, "loved");
    await a.sync();
    expect(await stored()).toEqual({ 2: "loved" });
    expect(a.list.state.step?.says).toBe("That isn’t undone yet, because there was no answer.");
    a.steam = {};
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
    expect(a.list.state.step?.says).toBe("Taken back");
  });

  test.each(["its own tab", "the other tab", "both at once"])("with two tabs open a removal keeps its Undo where it was pressed (%s first)", async (first) => {
    const { a, b } = await twoDevices();
    const other = a.open();
    void other.list.state;
    removeSteam(a.list);
    if (first === "both at once") await Promise.all(a.tabs.map(({ sync }) => sync.now()));
    else for (const { sync } of first === "its own tab" ? a.tabs : a.tabs.toReversed()) await sync.now();
    expect(other.list.state.step).toBeNull();
    expect(a.list.state).toMatchObject({ canUndo: true, step: { says: "Removed Steam games", undone: false } });
    a.list.undo(a.list.state.step!.number);
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test("a removal without an answer says so and counts later, with its Undo", async () => {
    const { a, b } = await twoDevices();
    a.steam.losesQuestion = true;
    removeSteam(a.list);
    await a.sync();
    expect(a.list.state.step?.says).toBe("Your Steam games aren’t removed yet, because there was no answer.");
    a.steam = {};
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([]);
    expect(a.list.state.step?.says).toBe("Removed Steam games");
    a.list.undo(a.list.state.step!.number);
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test("Undo that comes too late says so and changes nothing", async () => {
    const { a, b } = await twoDevices();
    removeSteam(a.list);
    await settle(a, b);
    const { number } = a.list.state.step!;
    importSteam(b.list, [[9, 400, 40]]);
    await settle(b, a);
    a.list.undo(number);
    await settle(a, b);
    expect(a.list.state.step?.says).toBe("Too late, your Steam games have changed.");
    expect(b.list.state.steam.games).toEqual([[9, 400, 40]]);
  });

  test("a join that another tab brings to the server keeps its note and Undo here", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    const other = guest.open();
    void other.list.state;
    guest.steam.losesQuestion = true;
    await guest.signIn(me);
    guest.steam = {};
    await other.sync.now();
    expect(guest.list.state.step?.says).toBe("Added 1 game from this browser");
    guest.list.undo(guest.list.state.step!.number);
    await settle(guest, b);
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test("Undo stays when another tab writes its own answer to the same removal over the first one", async () => {
    const { a, b } = await twoDevices();
    removeSteam(a.list);
    await a.sync();
    const other = a.open();
    const { written, ...theirs } = JSON.parse(a.storage.getItem("goodplay.steam")!);
    expect(written).toBeDefined();
    a.storage.of(other.list).setItem("goodplay.steam", JSON.stringify(theirs));
    expect(a.list.state).toMatchObject({ canUndo: true, step: { says: "Removed Steam games" } });
    a.list.undo(a.list.state.step!.number);
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test("a removal pressed while the guest's games travel wins", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    guest.steam.before = () => removeSteam(guest.list);
    await guest.signIn(me);
    await settle(guest, b);
    expect([(await libraryOf())!.games, guest.list.state.steam.games, b.list.state.steam.games]).toEqual([[], [], []]);
    expect(guest.list.state.step?.says).toBe("Removed Steam games");
  });

  test("a join whose answer got lost happens once and still has its note and Undo", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    guest.steam.losesAnswer = true;
    await guest.signIn(me);
    guest.steam = {};
    await guest.sync();
    expect(await libraryOf()).toEqual({ revision: 2, games: [[1, 120, 10], [2, 60, 20]] });
    expect(guest.list.state.step?.says).toBe("Added 1 game from this browser");
    guest.list.undo(guest.list.state.step!.number);
    await settle(guest, b);
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test("a join whose answer got lost never comes back after a removal", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    importSteam(guest.list, [[2, 60, 20]]);
    guest.steam.losesAnswer = true;
    await guest.signIn(me);
    await b.sync();
    removeSteam(b.list);
    await b.sync();
    guest.steam = {};
    await settle(guest, b);
    expect([(await libraryOf())!.games, guest.list.state.steam.games]).toEqual([[], []]);
    expect(guest.list.state.steam.change?.problem).toBe("changed");
  });

  test("rejects malformed, oversized and anonymous uploads", () => {
    const request = { account: me, since: 0, now: Date.now(), changes: { games: [], states: [], traits: [], forget: null } };
    const game = [1, 3, 2];
    for (const games of [[game, game], [[1, 0, 40]], [[-1, 3, 4]], [[1, 3, -1]], [[1, 4, 3, "name"]], Array(50_001).fill(game)]) {
      expect(readListQuestion({ ...request, steam: { revision: 0, games } })).toBeNull();
    }
    expect(readListQuestion({ ...request, account: null, steam: { revision: 0, games: [game] } })).toBeNull();
  });
});
