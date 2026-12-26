import { setTimeout as pause } from "node:timers/promises";
import { beforeEach, describe, expect, test } from "vitest";
import { end, leave } from "../app/account/depart.ts";
import { Sync } from "../app/account/sync.ts";
import { OwnList } from "../app/taste/list.ts";
import type { Keeper } from "../app/taste/storage.ts";
import { joinAccounts } from "../core/accounts/join.ts";
import { readList, readListQuestion, syncList } from "../core/accounts/list.ts";
import { migrate } from "../core/db/migrate.ts";
import type { ListAnswer, ListQuestion } from "../core/taste/changes.ts";
import { EMPTY_FORM, isPlayed, playedIn, readForm, say, sayState, type TasteForm } from "../core/taste/verdicts.ts";
import { testDatabase } from "./support/database.ts";

/**
 * Where somebody is with a game, apart from what they think of it. "Want to
 * play" was a verdict before. Pages, servers, backups and lists from then have
 * to go on working, so what they say stands here word for word.
 */
const sql = await testDatabase();
const [CELESTE, HADES, TUNIC] = [{ id: 1, name: "Celeste" }, { id: 2, name: "Hades" }, { id: 3, name: "Tunic" }];
const words = ({ games }: Pick<TasteForm, "games">) => Object.fromEntries(games.map(({ id, verdict }) => [id, verdict]));
const states = (form: Pick<TasteForm, "states">) => Object.fromEntries((form.states ?? []).map(({ id, state }) => [id, state]));
const both = (form: Pick<TasteForm, "games" | "states">) => [words(form), states(form)];
/** Between two people's steps there is always more. */
const later = () => pause(5);

describe("the two things about a game", () => {
  const start = sayState(say(EMPTY_FORM, CELESTE, "loved", 1), CELESTE, "playing", 2);

  test("stand beside each other, and each is changed for itself", () => {
    expect(both(start)).toEqual([{ 1: "loved" }, { 1: "playing" }]);
    expect(both(say(start, CELESTE, "fine", 3))).toEqual([{ 1: "fine" }, { 1: "playing" }]);
    expect(both(sayState(start, CELESTE, "finished", 3))).toEqual([{ 1: "loved" }, { 1: "finished" }]);
    expect(both(say(start, CELESTE, null, 3))).toEqual([{}, { 1: "playing" }]);
    expect(both(sayState(start, CELESTE, null, 3))).toEqual([{ 1: "loved" }, {}]);
  });

  test("an opinion ends that somebody wants to play it, and wanting it once more ends no opinion", () => {
    const wanted = sayState(EMPTY_FORM, HADES, "want", 1);
    expect(both(wanted)).toEqual([{ 2: "want" }, { 2: "want" }]);
    const loved = say(wanted, HADES, "loved", 2);
    expect(both(loved)).toEqual([{ 2: "loved" }, {}]);
    expect(both(sayState(loved, HADES, "want", 3))).toEqual([{ 2: "loved" }, { 2: "want" }]);
    // The opinion came from a device with a clock that is ahead.
    expect(both(sayState(loved, HADES, "want", 1))).toEqual([{ 2: "loved" }, { 2: "want" }]);
  });

  test("say whether it was played", () => {
    expect([{}, { state: "want" as const }].map(isPlayed)).toEqual([false, false]);
    expect([{ opinion: "no" as const }, { state: "stopped" as const }, { opinion: "loved" as const, state: "want" as const }].map(isPlayed)).toEqual([true, true, true]);
    expect([...playedIn(sayState(sayState(start, HADES, "want", 4), TUNIC, "played", 5))].toSorted()).toEqual([1, 3]);
  });

  test("come back from outside as they were, and nonsense doesn't", () => {
    expect(readForm(JSON.parse(JSON.stringify(start)))).toEqual(start);
    const read = readForm({ ...EMPTY_FORM, states: [{ id: 1, state: "playing", at: 5, email: "somebody@example.com" }, { id: 2, state: "bored", at: 5 }, { id: "3", state: "played" }, null] });
    expect(read!.states).toEqual([{ id: 1, state: "playing", at: 5 }]);
  });
});

/** A browser with its storage, signed in to an account or not. */
class Browser {
  readonly entries = new Map<string, string>();
  account: string | null = null;
  isOnline = true;
  /** Answers as the version before states did. */
  isServerOlder = false;
  list!: OwnList;
  sync!: Sync;

  constructor() {
    this.open();
  }

  /** The page is opened anew. */
  open(): OwnList {
    const keeper: Keeper = { getItem: (key) => this.entries.get(key) ?? null, setItem: (key, value) => void this.entries.set(key, value), removeItem: (key) => void this.entries.delete(key) };
    this.list = new OwnList(() => keeper);
    this.sync = new Sync(this.list, (question) => this.#ask(question));
    return this.list;
  }
  async #ask(question: ListQuestion) {
    if (!this.isOnline || !this.account) return this.account ? null : "signed out" as const;
    const sent = JSON.parse(JSON.stringify(question)) as ListQuestion;
    const answer = this.isServerOlder ? await olderServer(this.account, sent) : await syncList(sql, this.account, readListQuestion(sent)!);
    return JSON.parse(JSON.stringify(answer)) as ListAnswer;
  }
  async signIn(account: string) {
    this.account = account;
    this.list.join();
    await this.sync.now();
  }
  both = () => both(this.list.state.form);
  read = (key: string) => JSON.parse(this.entries.get(key) ?? "null") as Record<string, unknown> | null;
  /** What a page of the version before leaves in an entry. */
  write(key: string, value: unknown) {
    this.entries.set(key, JSON.stringify(value));
    this.list.reread(key);
  }
}

/** The version before states: it knows the four words and one table, and passes over everything else. */
async function olderServer(account: string, { since, changes }: ListQuestion): Promise<ListAnswer> {
  return sql.begin(async (tx) => {
    await tx`insert into account_lists (account_id) values (${account}) on conflict do nothing`;
    const [list] = await tx<[{ revision: number }]>`select revision from account_lists where account_id = ${account} for update`;
    const revision = list.revision + (changes.games.length > 0 ? 1 : 0);
    for (const { id, verdict, at, changed } of changes.games) {
      await tx`insert into account_verdicts (account_id, game_id, verdict, said_at, changed_at, revision) values (${account}, ${id}, ${verdict}, ${new Date(at)}, ${new Date(changed)}, ${revision})
        on conflict (account_id, game_id) do update set verdict = excluded.verdict, said_at = excluded.said_at, changed_at = excluded.changed_at, revision = excluded.revision`;
    }
    await tx`update account_lists set revision = ${revision} where account_id = ${account}`;
    if (list.revision === since) return { account, revision, now: Date.now() };
    const games = await tx<{ id: number; verdict: "loved"; at: Date }[]>`select game_id as id, verdict, said_at as at from account_verdicts where account_id = ${account} and verdict is not null order by said_at`;
    return { account, revision, now: Date.now(), form: { games: games.map((said) => ({ ...said, at: said.at.getTime() })), traits: {} } };
  });
}

let people = 0;
let me: string;
const newAccount = async (at = "@example.com") => {
  const id = `states-${++people}`;
  await sql`insert into accounts (id, email, email_verified) values (${id}, ${id + at}, true)`;
  return id;
};
beforeEach(async () => {
  me = await newAccount();
});
const stored = async (account = me) => both(await readList(sql, account));
const settle = async (...all: Browser[]) => {
  for (let round = 0; round < 2; round++) for (const one of all) await one.sync.now();
};
async function two() {
  const [phone, computer] = [new Browser(), new Browser()];
  await phone.signIn(me);
  await computer.signIn(me);
  return [phone, computer] as const;
}

describe("with an account", () => {
  test("both things are the same on every device, and the later word counts for each of them", async () => {
    const [phone, computer] = await two();
    phone.isOnline = false;
    phone.list.say(CELESTE, "loved");
    phone.list.sayState(CELESTE, "playing");
    await later();
    computer.list.sayState(CELESTE, "finished");
    await computer.sync.now();
    phone.isOnline = true;
    await settle(phone, computer);
    const all = [{ 1: "loved" }, { 1: "finished" }];
    expect([phone.both(), computer.both(), await stored()]).toEqual([all, all, all]);
  });

  test("undo takes back one's own step, and leaves what another device said about the other thing", async () => {
    const [phone, computer] = await two();
    phone.list.sayState(HADES, "want");
    await settle(phone, computer);
    phone.list.say(HADES, "loved");
    await settle(phone, computer);
    computer.list.sayState(HADES, "finished");
    await settle(computer, phone);
    phone.list.undo();
    await settle(phone, computer);
    expect([phone.both(), await stored()]).toEqual([[{}, { 2: "finished" }], [{}, { 2: "finished" }]]);
    phone.list.undo();
    expect(phone.both()).toEqual([{}, { 2: "finished" }]);
  });

  test("undo brings back that somebody wanted to play it", async () => {
    const [phone] = await two();
    phone.list.sayState(HADES, "want");
    phone.list.say(HADES, "loved");
    phone.list.undo();
    await phone.sync.now();
    expect([phone.both(), await stored()]).toEqual([[{ 2: "want" }, { 2: "want" }], [{ 2: "want" }, { 2: "want" }]]);
  });

  test("a list from this browser joins the one of the account, each thing for itself", async () => {
    const [first, second] = [new Browser(), new Browser()];
    first.list.say(CELESTE, "loved");
    second.list.sayState(CELESTE, "stopped");
    second.list.sayState(TUNIC, "want");
    await later();
    first.list.sayState(HADES, "want");
    await first.signIn(me);
    await second.signIn(me);
    expect(second.list.state.step?.says).toBe("Added 2 games from this browser");
    await settle(first, second);
    const all = [{ 1: "loved", 2: "want", 3: "want" }, { 1: "stopped", 2: "want", 3: "want" }];
    expect([first.both(), second.both(), await stored()]).toEqual([all, all, all]);
  });

  test("two accounts that become one keep both things, too", async () => {
    const [steam, phone, computer] = [await newAccount("@no-address.invalid"), new Browser(), new Browser()];
    await phone.signIn(steam);
    await computer.signIn(me);
    computer.list.say(CELESTE, "loved");
    phone.list.sayState(CELESTE, "playing");
    phone.list.sayState(HADES, "want");
    await settle(phone, computer);
    expect(await joinAccounts(sql, steam, me)).toBe(me);
    expect(await stored()).toEqual([{ 1: "loved", 2: "want" }, { 1: "playing", 2: "want" }]);
  });

  test("signing out leaves none of it in the browser", async () => {
    const [phone] = await two();
    phone.list.sayState(CELESTE, "playing");
    await phone.sync.now();
    phone.account = null;
    leave(phone.list, "out");
    expect([...phone.entries.keys()]).toEqual([]);
  });

  test("deleting the account deletes it", async () => {
    const [phone] = await two();
    phone.list.sayState(CELESTE, "playing");
    await phone.sync.now();
    await sql`delete from accounts where id = ${me}`;
    expect(await sql`select from account_states where account_id = ${me}`).toHaveLength(0);
  });
});

describe("a page of the version before", () => {
  /** Its entry in the storage. */
  const older = (...games: [number, string, number][]) => ({ goodplay: "taste", version: 1, games: games.map(([id, verdict, at]) => ({ id, name: `Game ${id}`, verdict, at })), traits: {} });

  test("left a list in which people wanted to play something, and still do", () => {
    const browser = new Browser();
    browser.write("goodplay.taste", older([1, "loved", 5], [2, "want", 6]));
    expect(browser.open().state.form.states).toEqual([{ id: 2, name: "Game 2", state: "want", at: 6 }]);
    browser.list.sayState(CELESTE, "finished");
    // It can go on reading this.
    expect(browser.read("goodplay.taste")).toEqual(older([1, "loved", 5], [2, "want", 6]));
  });

  test("is still open beside a new one: what it says counts, and it takes no state away", () => {
    const browser = new Browser();
    browser.list.sayState(CELESTE, "playing");
    browser.list.sayState(HADES, "want");
    browser.list.sayState(TUNIC, "want");
    const now = Date.now() + 100;
    // It took back Hades, loved Tunic and wants to play a fourth one.
    browser.write("goodplay.taste", older([3, "loved", now], [4, "want", now + 1]));
    expect(browser.both()).toEqual([{ 3: "loved", 4: "want" }, { 1: "playing", 4: "want" }]);
    browser.write("goodplay.taste", older([1, "want", now + 2]));
    expect(browser.both()).toEqual([{ 1: "want" }, { 1: "want" }]);
  });

  test("signs somebody out, and no state of theirs stays", async () => {
    const [phone] = await two();
    phone.list.sayState(CELESTE, "playing");
    await phone.sync.now();
    phone.entries.delete("goodplay.taste");
    phone.entries.delete("goodplay.account");
    phone.list.reread("goodplay.account");
    expect([phone.both(), [...phone.entries.keys()]]).toEqual([[{}, {}], []]);
  });

  test("signs somebody in, and the states of this browser go along", async () => {
    const browser = new Browser();
    browser.list.sayState(CELESTE, "playing");
    browser.account = me;
    browser.write("goodplay.account", { is: "in", account: me, revision: 0, waiting: { forget: null, games: [], traits: [] } });
    await browser.sync.now();
    expect(await stored()).toEqual([{}, { 1: "playing" }]);
  });

  test("took a newer list without its states, and a new page gets them all the same", async () => {
    const [phone, computer] = await two();
    computer.list.sayState(CELESTE, "playing");
    await computer.sync.now();
    const [{ revision }] = await sql<[{ revision: number }]>`select revision from account_lists where account_id = ${me}`;
    phone.write("goodplay.account", { ...phone.read("goodplay.account"), revision });
    await phone.sync.now();
    expect(phone.both()).toEqual([{}, { 1: "playing" }]);
  });

  test("sends its four words, and gets answers that it can read", async () => {
    const ask = async (since: number, id: number, verdict: string | null, base = since) => {
      const at = Date.now();
      const question = { account: me, since, now: at, changes: { forget: null, games: [{ id, verdict, at, changed: at, base }], traits: [] } };
      await later();
      return syncList(sql, me, readListQuestion(question)!);
    };
    const { revision } = await ask(0, 1, "want");
    expect(await stored()).toEqual([{ 1: "want" }, { 1: "want" }]);
    expect(await ask(revision, 1, "loved")).not.toHaveProperty("form");
    expect(await stored()).toEqual([{ 1: "loved" }, {}]);
    await ask(revision + 1, 1, "want");
    expect(await stored()).toEqual([{ 1: "want" }, { 1: "want" }]);
    await ask(revision + 2, 1, null);
    expect(await stored()).toEqual([{}, {}]);
  });

  test("takes back an opinion, and hears that somebody still wants to play it once more", async () => {
    const [phone] = await two();
    phone.list.say(CELESTE, "loved");
    phone.list.sayState(CELESTE, "want");
    await phone.sync.now();
    await later();
    const at = Date.now();
    const { link } = phone.list.state;
    const since = link?.is === "in" ? link.revision : 0;
    const { form } = await syncList(sql, me, readListQuestion({ account: me, since, now: at, changes: { games: [{ id: 1, verdict: null, at, changed: at, base: since }], traits: [] } })!);
    expect(words(form!)).toEqual({ 1: "want" });
  });

  test("was offline with something to send, which a new page sends", async () => {
    const [phone, computer] = await two();
    computer.list.sayState(HADES, "want");
    await settle(computer, phone);
    await later();
    const { link } = phone.list.state;
    const [at, base] = [Date.now(), link?.is === "in" ? link.revision : 0];
    phone.write("goodplay.taste", older([1, "want", at]));
    phone.write("goodplay.account", { ...phone.read("goodplay.account"), waiting: { forget: null, traits: [], games: [{ id: 1, verdict: "want", at, changed: at, base }, { id: 2, verdict: null, at, changed: at, base }] } });
    phone.open();
    await settle(phone, computer);
    expect([phone.both(), computer.both(), await stored()]).toEqual(Array.from({ length: 3 }, () => [{ 1: "want" }, { 1: "want" }]));
  });
});

describe("a page of the version before that says something after a new one", () => {
  const older = (...games: [number, string, number][]) => ({ goodplay: "taste", version: 1, games: games.map(([id, verdict, at]) => ({ id, verdict, at })), traits: {} });
  const nothing = { forget: null, games: [], traits: [] };

  test("takes back “want to play” before the account has heard of it, and it comes back nowhere", async () => {
    const [phone, computer] = await two();
    phone.isOnline = false;
    phone.list.sayState(HADES, "want");
    await later();
    const at = Date.now();
    phone.entries.delete("goodplay.taste");
    // It has sent its own word already, and the new page still has the one from before.
    phone.write("goodplay.account", { ...phone.read("goodplay.account"), waiting: nothing });
    phone.isOnline = true;
    await syncList(sql, me, readListQuestion({ account: me, since: 0, now: at, changes: { games: [{ id: 2, verdict: null, at, changed: at, base: 0 }] } })!);
    await settle(phone, computer);
    expect([phone.both(), computer.both(), await stored()]).toEqual([[{}, {}], [{}, {}], [{}, {}]]);
  });

  test("takes it back without an account and signs in, and it isn't in the account", async () => {
    const browser = new Browser();
    browser.list.sayState(HADES, "want");
    browser.list.sayState(CELESTE, "playing");
    browser.account = me;
    browser.entries.delete("goodplay.taste");
    browser.write("goodplay.account", { is: "in", account: me, revision: 0, waiting: nothing });
    await settle(browser);
    expect([browser.both(), await stored()]).toEqual([[{}, { 1: "playing" }], [{}, { 1: "playing" }]]);
  });

  test("takes back an opinion, and a state that still waits is sent all the same", async () => {
    const [phone] = await two();
    phone.list.say(CELESTE, "loved");
    await phone.sync.now();
    phone.isOnline = false;
    phone.list.sayState(CELESTE, "playing");
    await later();
    const at = Date.now();
    phone.entries.delete("goodplay.taste");
    phone.write("goodplay.account", { ...phone.read("goodplay.account"), waiting: { ...nothing, games: [{ id: 1, verdict: null, at, changed: at, base: 1 }] } });
    phone.isOnline = true;
    await settle(phone);
    expect([phone.both(), await stored()]).toEqual([[{}, { 1: "playing" }], [{}, { 1: "playing" }]]);
  });

  test("ends “want to play” on a computer whose clock is an hour behind, and the new page hears of it", async () => {
    const [phone] = await two();
    phone.list.sayState(HADES, "want");
    await phone.sync.now();
    const [at, base] = [Date.now() - 3_600_000, 1];
    phone.write("goodplay.taste", older([2, "loved", at]));
    phone.write("goodplay.account", { ...phone.read("goodplay.account"), waiting: { ...nothing, games: [{ id: 2, verdict: "loved", at, changed: at, base }] } });
    await settle(phone);
    expect([phone.both(), await stored()]).toEqual([[{ 2: "loved" }, {}], [{ 2: "loved" }, {}]]);
  });

  test("signs somebody in again whose time was over, and the states that had waited are sent", async () => {
    const [phone] = await two();
    phone.isOnline = false;
    phone.list.say(CELESTE, "loved");
    phone.list.sayState(CELESTE, "want");
    phone.list.sayState(HADES, "playing");
    phone.list.sayState(TUNIC, "want");
    end(phone.list);
    const at = Date.now();
    phone.isOnline = true;
    // Since then it has taken back what they wanted to play.
    phone.write("goodplay.taste", older([1, "loved", at - 1]));
    phone.write("goodplay.account", { is: "in", account: me, revision: 0, waiting: { ...nothing, games: [{ id: 1, verdict: "loved", at: at - 100, changed: at - 100, base: 0 }] } });
    await settle(phone);
    expect([phone.both(), await stored()]).toEqual(Array.from({ length: 2 }, () => [{ 1: "loved" }, { 1: "want", 2: "playing" }]));
  });
});

describe("a server of the version before", () => {
  test("forgets everything, and with it what somebody wants to play", async () => {
    const [phone] = await two();
    phone.list.sayState(CELESTE, "want");
    phone.list.say(HADES, "loved");
    phone.list.sayState(HADES, "want");
    await phone.sync.now();
    await sql`delete from account_verdicts where account_id = ${me}`;
    expect(await stored()).toEqual([{}, {}]);
  });

  test("hears that somebody wants to play something, and all other states wait for the next one", async () => {
    const [phone, computer] = await two();
    phone.isServerOlder = computer.isServerOlder = true;
    phone.list.sayState(CELESTE, "want");
    phone.list.sayState(HADES, "playing");
    // Nothing is left that it could take, so somebody can sign out.
    expect(await phone.sync.now()).toBe(true);
    await computer.sync.now();
    expect([phone.both(), computer.both()]).toEqual([[{ 1: "want" }, { 1: "want", 2: "playing" }], [{ 1: "want" }, { 1: "want" }]]);
    expect(await stored()).toEqual([{ 1: "want" }, { 1: "want" }]);
    phone.isServerOlder = computer.isServerOlder = false;
    await settle(phone, computer);
    expect([computer.both(), await stored()]).toEqual([phone.both(), phone.both()]);
  });

  test("changes what somebody wants to play, and loses no other state", async () => {
    const [phone, computer] = await two();
    phone.list.sayState(CELESTE, "want");
    phone.list.sayState(HADES, "want");
    phone.list.sayState(TUNIC, "playing");
    await settle(phone, computer);
    await later();
    computer.isServerOlder = true;
    computer.list.say(CELESTE, "loved");
    computer.list.sayState(HADES, null);
    computer.list.say(TUNIC, "fine");
    await computer.sync.now();
    await phone.sync.now();
    expect([phone.both(), await stored()]).toEqual(Array.from({ length: 2 }, () => [{ 1: "loved", 3: "fine" }, { 3: "playing" }]));
  });

  test("isn't asked over and over for states that it doesn't know", async () => {
    const phone = new Browser();
    phone.isServerOlder = true;
    phone.list.sayState(CELESTE, "playing");
    await phone.signIn(me);
    await phone.sync.now();
    const before = phone.list.state;
    await phone.sync.now();
    expect(phone.list.state).toBe(before);
  });
});

test("the migration makes a state of every “want to play” that was a verdict", async () => {
  await sql.unsafe("drop function account_states_follow cascade; drop table account_states; delete from migrations where name = '020_states.sql'");
  await sql`insert into account_lists (account_id, revision) values (${me}, 3)`;
  await sql`insert into account_verdicts (account_id, game_id, verdict, said_at, changed_at, revision) values
    (${me}, 1, 'want', now(), now(), 1), (${me}, 2, 'loved', now(), now(), 2), (${me}, 3, null, now(), now(), 3)`;
  expect(await migrate(sql)).toEqual(["020_states.sql"]);
  expect(await stored()).toEqual([{ 1: "want", 2: "loved" }, { 1: "want" }]);
});
