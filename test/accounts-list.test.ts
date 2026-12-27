import { turnWord } from "../app/taste/turn-word.ts";
import { setTimeout as pause } from "node:timers/promises";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { Sync } from "../app/account/sync.ts";
import { eligibleSteam } from "../core/steam/library.ts";
import { type Keeper, OwnList } from "../app/taste/list.ts";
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
  // A sleeping tab can miss both the notification and changes to its local
  // view of the keys. Here a turn sees the shared copy. In Firefox and WebKit
  // even a tab holding the lock can sometimes read an older copy.
  readonly behind = new Map<OwnList, Map<string, string>>();
  delay(tab: OwnList, stale: boolean) {
    this.tabs.delete(tab);
    if (stale) this.behind.set(tab, new Map(this.entries));
  }
  catchUp(tab: OwnList) {
    this.behind.delete(tab);
    this.tabs.add(tab);
    tab.reread(null);
  }
  of = (tab: OwnList): Keeper => ({
    getItem: (key) => (this.behind.get(tab) ?? this.entries).get(key) ?? null,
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
  loseRating: "question" | "answer" | null = null;
  /** Something happens before a change to the games from Steam gets there, or its answer is lost, or the whole of it. */
  steam: { before?: () => unknown; losesAnswer?: boolean; losesQuestion?: boolean } = {};
  readonly tabs: { list: OwnList; sync: Sync }[] = [];

  constructor() {
    this.open();
  }
  /** Opens a tab. */
  open() {
    const list: OwnList = new OwnList(() => this.storage.of(list), (change) => {
      this.storage.behind.delete(list);
      return change();
    });
    this.storage.tabs.add(list);
    const sync = new Sync(list, async (question) => {
      this.asked += 1;
      if (!this.isOnline || this.asked > this.breaksAfter) return null;
      if (!this.account) return "signed out";
      // As it goes over the line.
      const read = readListQuestion(JSON.parse(JSON.stringify({ ...question, now: question.now + this.clock })));
      if (!read) throw new Error("The server would have refused this.");
      if (read.account !== null && read.account !== this.account) return "another account";
      if (!read.steam?.games) {
        const lost = hasChanges(read.changes) && this.loseRating;
        if (lost === "question") return null;
        const answer = await syncList(sql, this.account, read, this.importsSteam);
        return lost === "answer" ? null : answer;
      }
      const account = this.account;
      if (this.steam.losesQuestion) return null;
      const { before } = this.steam;
      delete this.steam.before;
      await before?.();
      const answer = await syncList(sql, account, read, this.importsSteam);
      return this.steam.losesAnswer ? null : answer;
    });
    this.tabs.push({ list, sync });
    return { list, sync };
  }
  get tab() {
    return this.tabs[0]!;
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
    await guest.list.undo();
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
  test("a joining tab can still rate after the other tab finishes that visit", async () => {
    const device = new Device();
    device.account = me;
    device.list.join();
    const other = device.open();
    expect(other.list.state.link?.is).toBe("joining");
    device.storage.delay(other.list, false);
    await device.sync();
    other.list.say(TUNIC, "loved");
    await other.sync.now();
    expect(await stored()).toEqual({ 3: "loved" });
  });

  test("Undo in an old tab cannot take back the next person's identical word", async () => {
    const device = new Device(), next = await newAccount();
    await device.signIn(me);
    const other = device.open();
    other.list.say(HADES, "loved");
    await other.sync.now();
    device.storage.delay(other.list, false);
    device.list.leave("out");
    await device.signIn(next);
    device.list.say(HADES, "loved");
    await device.sync();
    await other.list.undo();
    await other.sync.now();
    expect(other.list.state.link).toMatchObject({ account: next });
    expect(await stored(next)).toEqual({ 2: "loved" });
  });

  test.each(["Ctrl+Z", "button"])("Undo while a press waits under a Steam removal note via %s", async (how) => {
    const gate = Promise.withResolvers<void>();
    const storage = new Storage();
    const tab = new OwnList(() => storage, (change) => gate.promise.then(change));
    const back = vi.fn<() => Promise<boolean>>(async () => true);
    tab.library({ revision: 1, games: [] }, { says: "Removed Steam games", back });
    const press = tab.say(HADES, "loved");
    const undo = tab.undo(how === "button" ? tab.state.step!.number : undefined);
    gate.resolve();
    await Promise.all([press, undo]);
    expect(back).toHaveBeenCalledTimes(how === "button" ? 1 : 0);
    expect(said(tab.state.form)).toEqual(how === "button" ? { 2: "loved" } : {});
  });

  test("two offline ratings survive a delayed storage update and a reload", async () => {
    const device = new Device();
    await device.signIn(me);
    const { list } = device.open();
    expect(list.state.link).toMatchObject({ account: me });
    device.storage.delay(list, true);
    device.list.say(CELESTE, "loved");
    list.say(HADES, "fine");
    await device.open().sync.now();
    expect(await stored()).toEqual({ 1: "loved", 2: "fine" });
  });

  test("an old page refreshes across a switch without saving the press", async () => {
    const device = new Device(), next = await newAccount();
    await device.signIn(me);
    const { list, sync } = device.open();
    expect(list.state.link).toMatchObject({ account: me });
    device.storage.delay(list, false);
    device.list.leave("out");
    await device.signIn(next);
    const before = new Map(device.storage.entries);
    list.say(HADES, "fine");
    expect(list.state.link).toMatchObject({ account: next });
    expect(device.storage.entries).toEqual(before);
    await sync.now();
    expect(await stored(next)).toEqual({});
    device.list.leave("out");
    await device.signIn(me);
    expect(await stored()).toEqual({});
  });

  test("a form arriving before its account cannot become guest games", async () => {
    const device = new Device();
    await device.signIn(me);
    device.list.say(HADES, "fine");
    const guest = new Device();
    guest.storage.setItem("goodplay.taste", device.storage.getItem("goodplay.taste")!);
    expect(guest.says()).toEqual({});
  });

  test("an answer for the first of two words in one millisecond leaves the second waiting", async () => {
    const device = new Device();
    await device.signIn(me);
    const other = device.open();
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now());
    try {
      device.list.say(CELESTE, "loved");
      const sending = device.sync();
      other.list.say(CELESTE, "fine");
      await sending;
      await other.sync.now();
      expect(await stored()).toEqual({ 1: "fine" });
    } finally {
      clock.mockRestore();
    }
  });

  test("hiding finishes local presses once, before the last request, even if the page returns", async () => {
    const device = new Device();
    await device.signIn(me);
    const gate = Promise.withResolvers<void>();
    const tab = new OwnList(() => device.storage, (change) => gate.promise.then(change));
    const first = tab.say(CELESTE, "loved");
    const second = tab.say(HADES, "fine");
    tab.finishPresses();
    tab.finishPresses();
    const back = device.open();
    await back.sync.now(true);
    expect(await stored()).toEqual({ 1: "loved", 2: "fine" });
    back.list.say(CELESTE, "no");
    gate.resolve();
    await Promise.all([first, second]);
    await device.open().sync.now();
    expect(await stored()).toEqual({ 1: "no", 2: "fine" });
  });

  test.each([false, true])("a press waiting through an account switch is discarded, hiding: %s", async (hide) => {
    const device = new Device(), next = await newAccount();
    await device.signIn(me);
    const gate = Promise.withResolvers<void>();
    const tab = new OwnList(() => device.storage, (change) => gate.promise.then(change));
    const press = tab.say(HADES, "loved");
    device.list.leave("out");
    await device.signIn(next);
    tab.reread(null);
    if (hide) tab.finishPresses();
    gate.resolve();
    await press;
    await device.sync();
    expect(await stored(next)).toEqual({});
    device.list.leave("out");
    await device.signIn(me);
    expect(await stored()).toEqual({});
  });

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
    device.list.leave("out");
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
      device.list.leave("out");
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
    device.list.leave("out");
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
    device.list.leave("out");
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
    device.list.leave("out");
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
    expect(device.list.state).toMatchObject({ link: { is: "ended" }, step: { signIn: true } });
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
    device.list.leave("out");
    expect(device.list.state.step!.says).toContain("Your last changes follow");
    await device.signIn(me);
    expect([device.says(), await stored()]).toEqual([{ 2: "loved" }, { 2: "loved" }]);
    device.list.leave("delete");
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
    expect([...device.storage.entries.keys()]).toEqual(["goodplay.account", "goodplay.states"]);
    device.list.leave("out");
    await device.signIn(me);
    expect(await stored()).toEqual({ 1: "loved" });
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

const libraryOf = async (account = me) => (await sql<{ games: number[][]; revision: number }[]>`select steam_games as games, steam_revision as revision from account_lists where account_id = ${account}`)[0];

describe("From Steam", () => {
  beforeAll(() => loadMadeUpCatalog(sql), 60_000);
  async function twoDevices() {
    const a = new Device();
    const b = new Device();
    await a.tab.sync.steam([[1, 120, 10]]);
    await a.signIn(me);
    await b.signIn(me);
    return { a, b };
  }

  test.each(["another account", "the same account"])("delayed storage event after signing in to %s cannot transfer Undo", async (who) => {
    const { a } = await twoDevices();
    await a.tab.sync.steam([], "remove");
    await a.sync();
    const step = a.list.state.step!.number;
    a.storage.tabs.delete(a.list); // the event has not arrived
    const next = a.open();
    next.list.leave("out");
    a.account = who === "another account" ? await newAccount() : me;
    next.list.join();
    await next.sync.now();
    await a.list.undo(step);
    next.list.reread(null);
    await next.sync.now();
    expect(next.list.state.steam.games).toEqual([]);
    expect(await sql`select from account_lists where steam_games <> '[]' and account_id = ${a.account}`).toHaveLength(0);
  });

  test("Undo waits for the account on the server and never publishes to a different session", async () => {
    const { a } = await twoDevices();
    await a.tab.sync.steam([], "remove");
    await a.sync();
    a.account = await newAccount();
    await a.list.undo();
    expect(a.list.state.steam.games).toEqual([]);
    await a.sync();
    expect(a.list.state.steam.games).toEqual([]);
  });

  test("a stale removal never acknowledges a disconnect with the same empty answer", async () => {
    const { a } = await twoDevices();
    await sql.begin((tx) => disconnectSteam(tx, me));
    await a.tab.sync.steam([], "remove");
    await a.sync();
    const note = a.list.state.step;
    await a.list.undo();
    await a.sync();
    expect(a.list.state.steam.games).toEqual([]);
    expect(note?.undone).toBe(true);
  });

  test("a conflicting removal retires its own notice without undoing an earlier rating", async () => {
    const { a, b } = await twoDevices();
    a.list.say(HADES, "loved");
    await a.sync();
    await b.tab.sync.steam([[9, 400, 40]]);
    await b.sync();
    await a.tab.sync.steam([], "remove");
    const notice = a.list.state.step?.number ?? -1;
    await a.sync();
    const after = a.list.state.step;
    await a.list.undo(notice);
    await a.sync();
    expect(await stored()).toEqual({ 2: "loved" });
    expect(after?.undone).toBe(true);
    await a.list.undo();
    expect(a.says()).toEqual({});
  });

  test("a new guest removal in another tab owns its own Undo", async () => {
    const a = new Device();
    await a.tab.sync.steam([[1, 120, 10]]);
    await a.tab.sync.steam([], "remove");
    a.storage.tabs.delete(a.list);
    const b = a.open();
    await b.sync.steam([[2, 60, 20]]);
    await b.sync.steam([], "remove");
    await a.list.undo();
    b.list.reread(null);
    expect(b.list.state.steam.games).toEqual([]);
  });

  test("Undo after a successful removal waits for the server and loses to another refresh", async () => {
    const { a, b } = await twoDevices();
    await a.tab.sync.steam([], "remove");
    await settle(a, b);
    const notice = a.list.state.step!.number;
    await b.tab.sync.steam([[9, 400, 40]]);
    await b.sync();
    const undo = a.list.undo(notice);
    expect(a.list.state.steam.games).toEqual([]);
    await undo;
    await a.sync();
    expect(a.list.state.step?.says).toBe("Your Steam games have changed.");
    expect(a.list.state.steam.games).toEqual([[9, 400, 40]]);
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[9, 400, 40]]);
  });

  test("too many games leave both accounts intact and discard the guest import", async () => {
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
    await guest.tab.sync.steam([[1, 1, 1]]);
    guest.list.say(HADES, "loved");
    await guest.signIn(me);
    expect(guest.list.state.step?.says).toBe("Your Steam games didn’t come along, but you can import them again.");
    expect(await stored()).toEqual({ 2: "loved" });
    expect(guest.list.state.steam.games).toHaveLength(50_000);
    await expect(joinAccounts(sql, me, other)).rejects.toThrow("Too many Steam games");
    expect(await sql`select jsonb_array_length(steam_games) as n from account_lists where account_id in (${me},${other}) order by n`).toEqual([{ n: 1 }, { n: 50000 }]);
  });

  test("a guest keeps only catalog numbers, minutes and import times, then takes them to another device", async () => {
    const guest = new Device();
    guest.list.say(HADES, "no");
    const form = guest.list.state.form;
    await guest.tab.sync.steam([[1, 200, 30], [2, 60, 30]]);
    expect(guest.open().list.state.steam.games).toEqual([[1, 200, 30], [2, 60, 30]]);
    expect(guest.list.state.form).toEqual(form);
    await guest.sync();
    expect(guest.asked).toBe(0);
    expect(await guest.signIn(me)).toBe(true);
    const phone = new Device();
    await phone.signIn(me);
    expect(phone.list.state.steam.games).toEqual([[1, 200, 30], [2, 60, 30]]);
    expect(phone.says()).toEqual({ 2: "no" });
    await phone.tab.sync.steam([[9, 500, 60], [2, 80, 60]]);
    await settle(phone, guest);
    expect(guest.list.state.steam.games).toEqual([[9, 500, 60], [2, 80, 60]]);
    expect(await stored()).toEqual({ 2: "no" });
    expect(await readList(sql, me)).not.toHaveProperty("steam");
    await guest.tab.sync.steam([], "remove");
    await settle(guest, phone);
    expect(phone.list.state.steam.games).toEqual([]);
    await guest.list.undo();
    await settle(guest, phone);
    expect(phone.list.state.steam.games).toEqual([[9, 500, 60], [2, 80, 60]]);
    guest.list.leave("out");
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
    await a.tab.sync.steam([[1, 500, 20], [2, 55, 20]]);
    await a.sync();
    const b = new Device();
    await b.tab.sync.steam([[1, 700, 40], [9, 300, 40]]);
    await b.signIn(me);
    await a.sync();
    expect(a.list.state.steam.games).toEqual([[1, 700, 40], [9, 300, 40], [2, 55, 20]]);
    const other = await newAccount("@no-address.invalid");
    const c = new Device();
    await c.tab.sync.steam([[1, 90, 50], [10, 33, 50]]);
    await c.signIn(other);
    expect(await joinAccounts(sql, me, other)).toBe(me);
    await a.sync();
    expect(a.list.state.steam.games).toEqual([[9, 300, 40], [1, 90, 50], [2, 55, 20], [10, 33, 50]]);
  });

  test("an old offline refresh cannot restore a removed library", async () => {
    const a = new Device();
    const b = new Device();
    await a.tab.sync.steam([[1, 800, 30]]);
    await a.signIn(me);
    await b.signIn(me);
    await a.tab.sync.steam([], "remove");
    await a.sync();
    await b.tab.sync.steam([[2, 600, 40]]);
    await settle(b, a);
    expect(b.list.state.steam.games).toEqual([]);
    expect(a.list.state.steam.games).toEqual([]);
  });

  const hide = (id: number, hidden = true) => sql`update catalog set erotic = ${hidden} where game_id = ${id}`;

  test.each(["the guest", "the account"])("a game of %s that left the catalog is dropped and stops nothing", async (whose) => {
    const { b } = await twoDevices();
    await b.tab.sync.steam([[1, 120, 10], [9, 50, 10]]);
    await b.sync();
    const guest = new Device();
    guest.list.say(HADES, "loved");
    await guest.tab.sync.steam([[2, 60, 20], [10, 40, 20]]);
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
    await a.tab.sync.steam([[2, 60, 20]]);
    a.list.say(HADES, "loved");
    await a.sync();
    expect(await stored()).toEqual({ 2: "loved" });
    expect(a.list.state.steam.games).toEqual([[1, 120, 10]]);
    await a.tab.sync.steam([], "remove");
    await settle(a, b);
    expect([a.list.state.steam.games, b.list.state.steam.games]).toEqual([[], []]);
    expect(a.list.state.step?.says).toBe("Removed Steam games");
  });

  test("Undo that comes too late says so and changes nothing", async () => {
    const { a, b } = await twoDevices();
    await a.tab.sync.steam([], "remove");
    await settle(a, b);
    const { number } = a.list.state.step!;
    await b.tab.sync.steam([[9, 400, 40]]);
    await settle(b, a);
    await a.list.undo(number);
    await settle(a, b);
    expect(a.list.state.step?.says).toBe("Your Steam games have changed.");
    expect(b.list.state.steam.games).toEqual([[9, 400, 40]]);
  });

  test.each(["its own tab", "the other tab", "both at once"])("only the tab that removed the games has Undo (%s first)", async (first) => {
    const { a, b } = await twoDevices();
    const other = a.open();
    await a.tab.sync.steam([], "remove");
    if (first === "both at once") await Promise.all(a.tabs.map(({ sync }) => sync.now()));
    else for (const { sync } of first === "its own tab" ? a.tabs : a.tabs.toReversed()) await sync.now();
    expect(other.list.state.step).toBeNull();
    expect(a.list.state).toMatchObject({ canUndo: true, step: { says: "Removed Steam games", undone: false } });
    await a.list.undo(a.list.state.step!.number);
    await settle(a, b);
    expect(b.list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test.each(["off", "no question", "no answer"])("the guest offer goes once, after the ratings (%s)", async (why) => {
    const { b } = await twoDevices();
    const guest = new Device();
    guest.list.say(HADES, "loved");
    await guest.tab.sync.steam([[2, 60, 20]]);
    guest.importsSteam = why !== "off";
    guest.steam = { losesQuestion: why === "no question", losesAnswer: why === "no answer", before: async () => {
      expect(await stored()).toEqual({ 2: "loved" });
      expect(guest.list.state.steam.games).toEqual([[1, 120, 10]]);
    } };
    expect(await guest.signIn(me)).toBe(true);
    expect(guest.asked).toBe(3);
    expect(guest.list.state.step?.says).toContain("didn’t come along");
    expect(guest.storage.getItem("goodplay.steam")).not.toContain("[2,60,20]");
    guest.importsSteam = true;
    guest.steam = {};
    await settle(guest, b);
    expect(guest.list.state.steam.games).toEqual(why === "no answer" ? [[1, 120, 10], [2, 60, 20]] : [[1, 120, 10]]);
    expect(guest.asked).toBe(5);
    guest.list.leave("out");
    expect(guest.storage.getItem("goodplay.steam")).toBeNull();
  });

  test("removing during a guest offer cannot erase an unseen import from another device", async () => {
    const { b } = await twoDevices();
    const guest = new Device();
    await guest.tab.sync.steam([[2, 60, 20]]);
    guest.steam.before = async () => {
      expect(await b.tab.sync.steam([[9, 400, 40]])).toBe(true);
      expect(guest.list.state.steam.games).toEqual([[1, 120, 10]]);
      expect(await guest.tab.sync.steam([], "remove")).toBe(false);
    };
    await guest.signIn(me);
    await settle(guest, b);
    expect(guest.list.state.steam.games).toEqual([[9, 400, 40]]);
    expect((await libraryOf())?.games).toEqual([[9, 400, 40]]);
  });

  test.each(["Remove", "Undo"])("a second press of %s while the first is on its way does nothing", async (button) => {
    const { a } = await twoDevices();
    if (button === "Undo") await a.tab.sync.steam([], "remove");
    const press = () => button === "Remove" ? a.tab.sync.steam([], "remove") : a.list.undo(a.list.state.step!.number);
    const hold = Promise.withResolvers<void>();
    a.steam.before = () => hold.promise;
    const before = a.asked;
    const both = [press(), press()];
    hold.resolve();
    await Promise.all(both);
    expect(a.asked - before).toBe(1);
    expect(a.list.state.step?.says).toBe(button === "Remove" ? "Removed Steam games" : "Taken back");
    expect(a.list.state.canUndo).toBe(button === "Remove");
  });

  test("a guest whose session ends before joining keeps ratings and hears that Steam games were dropped", async () => {
    const guest = new Device();
    guest.list.say(HADES, "loved");
    await guest.tab.sync.steam([[1, 120, 10]]);
    guest.isOnline = false;
    await guest.signIn(me);
    guest.account = null;
    guest.isOnline = true;
    await guest.sync();
    expect(guest.list.state.step).toMatchObject({ says: "Your Steam games didn’t come along, but you can import them again.", undone: true });
    expect(guest.storage.getItem("goodplay.steam")).toBeNull();
    await guest.signIn(me);
    expect(await stored()).toEqual({ 2: "loved" });
    expect(guest.list.state.steam.games).toEqual([]);
  });

  test("a browser ignores a Steam entry belonging to another owner", async () => {
    const { a } = await twoDevices();
    a.storage.setItem("goodplay.steam", JSON.stringify({ of: await newAccount(), games: [[2, 60, 20]], revision: 1 }));
    const { list, sync } = a.open();
    expect(list.state.steam.games).toEqual([]);
    expect(a.storage.getItem("goodplay.steam")).toBeNull();
    await sync.now();
    expect(list.state.steam.games).toEqual([[1, 120, 10]]);
  });

  test("a lost removal answer gives no Undo, even after reading the empty account", async () => {
    const { a } = await twoDevices();
    a.steam.losesAnswer = true;
    expect(await a.tab.sync.steam([], "remove")).toBe(false);
    expect(a.list.state.steam.games).toEqual([[1, 120, 10]]);
    expect(a.list.state.step).toMatchObject({ says: "We couldn’t confirm the removal. Try again.", undone: true });
    await a.sync();
    expect(a.list.state.steam.games).toEqual([]);
    expect(a.list.state.canUndo).toBe(false);
  });

  test("a slow Steam write holds back no rating and never follows a sign-out", async () => {
    const { a } = await twoDevices();
    const hold = Promise.withResolvers<void>();
    a.steam.before = () => hold.promise;
    const pending = a.tab.sync.steam([[2, 60, 20]]);
    expect(a.list.state.steam.games).toEqual([[1, 120, 10]]);
    a.list.say(HADES, "loved");
    await a.sync();
    expect(await stored()).toEqual({ 2: "loved" });
    a.list.leave("out");
    await a.signIn(await newAccount());
    hold.resolve();
    await pending;
    await a.sync();
    expect(a.list.state.steam.games).toEqual([]);
    expect(a.says()).toEqual({});
  });

  // Replay a failure by its seed. A longer run: STEAM_RUNS=500 npx vitest run test/accounts-list.test.ts
  test("two accounts, two browsers and four tabs keep their own games, even with missing files", async () => {
    for (let seed = 1; seed <= Number(process.env.STEAM_RUNS ?? 8); seed++) {
      let n = seed;
      const pick = (size: number) => {
        n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
        return Math.floor(n / 2 ** 32 * size);
      };
      const people = [await newAccount(), await newAccount()];
      const browsers = [new Device(), new Device()];
      for (const browser of browsers) browser.open();
      const confirmed = new Map<number, string>();
      const owners = new Map<number, string>();
      const check = (id: number, who: string | undefined) => {
        if (who && !owners.has(id)) owners.set(id, who);
        expect(owners.get(id), `seed ${seed}, game ${id}`).toBe(who);
      };
      // Bind guest entries to the intended account before asking the server.
      const joining = (device: Device, who: string) => {
        const { link, form, steam } = device.list.state;
        if (link?.is === "in") return;
        for (const game of form.games) check(game.id, who);
        for (const [, , stamp] of steam.games) check(stamp, who);
      };
      const inspect = async () => {
        for (const who of people) {
          const form = await stored(who);
          for (const id of Object.keys(form).map(Number)) {
            check(id, who);
            confirmed.set(id, who);
          }
          const mine = [...confirmed].filter(([, account]) => account === who);
          for (const [id] of mine) expect(form[id], `seed ${seed}, lost ${id}`).toBe("loved");
          for (const game of (await libraryOf(who))?.games ?? []) check(game[2]!, who);
        }
        for (const { tabs } of browsers) for (const { list } of tabs) {
          const { link, form, steam } = list.state;
          const who = link?.is === "in" ? link.account : undefined;
          for (const game of form.games) check(game.id, who);
          for (const [, , stamp] of steam.games) check(stamp, who);
        }
      };
      // This was loaded on demand while joining and leaving. Losing it used to
      // leave the header signed in but hand the new rating to the next account.
      const first = browsers[pick(2)]!;
      vi.doMock("../app/account/seldom.ts", () => { throw new Error("File gone"); });
      try {
        await first.tab.sync.steam([[1, 120, 10]]);
        joining(first, people[0]!);
        await first.signIn(people[0]!);
        expect((await libraryOf(people[0]!))?.games).toEqual([[1, 120, 10]]);
        first.list.say(HADES, "loved");
        check(HADES.id, people[0]!);
        first.loseRating = seed % 2 ? "question" : "answer";
        await first.sync();
        first.loseRating = null;
        await first.sync();
        first.account = null;
        await first.sync();
      } finally {
        vi.doUnmock("../app/account/seldom.ts");
      }
      await first.sync();
      await first.signIn(people[1]!);
      await inspect();
      expect(await stored(people[0]!)).toEqual({ 2: "loved" });

      // Hold back news of an offline edit or a full change of visit.
      // Reload both lists before sending, so only persisted words count.
      const late = first.tabs[1]!.list;
      const [a, b] = [people[1]!, people[0]!];
      expect(late.state.link).toMatchObject({ account: a });
      first.storage.delay(late, !!pick(2));
      const switches = !!pick(2);
      if (switches) {
        first.list.leave("out");
        await first.signIn(b);
      }
      first.list.say({ id: 90, name: "Game" }, "loved");
      late.say({ id: 91, name: "Game" }, "loved");
      check(90, switches ? b : a);
      if (!switches) check(91, a);
      first.storage.catchUp(late);
      first.list.reread(null);
      await first.sync();
      if (switches) {
        first.list.leave("out");
        await first.signIn(a);
      }
      await inspect();
      expect(confirmed.get(90), `seed ${seed}, lost 90`).toBe(owners.get(90));
      expect(confirmed.get(91), `seed ${seed}, late press`).toBe(switches ? undefined : a);

      const play = async (step: number) => {
        const device = browsers[pick(2)]!;
        const { list, sync } = device.tabs[pick(2)]!;
        const id = 100 + step;
        device.loseRating = pick(6) === 0 ? (["question", "answer"] as const)[pick(2)]! : null;
        device.importsSteam = pick(5) !== 0;
        device.steam = { losesAnswer: pick(5) === 0, losesQuestion: pick(7) === 0 };
        switch (pick(11)) {
          case 0:
          case 1:
            device.account ??= people[pick(2)]!;
            joining(device, device.account);
            list.join();
            break;
          case 2:
            if (!(await sync.now())) break;
            list.leave("out");
            device.account = null;
            break;
          case 3:
            device.account = null;
            break;
          case 4:
          case 5:
            if (device.account) check(id, device.account);
            list.say({ id, name: "Game" }, "loved");
            break;
          case 6:
          case 7:
            if (device.account) check(1000 + id, device.account);
            await sync.steam([[1, id, 1000 + id]]);
            break;
          case 8:
            await sync.steam([], "remove");
            break;
          case 9:
            if (list.state.step?.says === "Removed Steam games") await list.undo(list.state.step.number);
            break;
          case 10:
            // Another account signed in without this tab seeing a sign-out.
            if (device.account) device.account = people.find((who) => who !== device.account)!;
            break;
        }
        await sync.now();
      };
      for (let step = 1; step <= 36; step++) {
        await play(step);
        await inspect();
      }
      for (const [i, device] of browsers.entries()) {
        device.steam = {};
        device.loseRating = null;
        const who = device.account ?? people[i]!;
        joining(device, who);
        await device.signIn(who);
      }
      await settle(...browsers);
      await inspect();
      for (const device of browsers) for (const { list } of device.tabs) {
        expect(said(list.state.form)).toEqual(await stored(device.account!));
        expect(list.state.steam.games).toEqual((await libraryOf(device.account!))?.games ?? []);
      }
    }
  }, 120_000 + Number(process.env.STEAM_RUNS ?? 0) * 1000);

  test("rejects malformed, oversized and anonymous uploads", () => {
    const request = { account: me, since: 0, now: Date.now(), changes: { games: [], states: [], traits: [], forget: null } };
    const game = [1, 3, 2];
    for (const games of [[game, game], [[1, 0, 40]], [[-1, 3, 4]], [[1, 3, -1]], [[1, 4, 3, "name"]], Array(50_001).fill(game)]) {
      expect(readListQuestion({ ...request, steam: { revision: 0, games } })).toBeNull();
    }
    expect(readListQuestion({ ...request, account: null, steam: { revision: 0, games: [game] } })).toBeNull();
  });
});
