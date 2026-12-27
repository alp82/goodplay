import { turnWord } from "../app/taste/turn-word.ts";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { EMPTY_FORM, FORM_VERSION, type TasteForm } from "../core/taste/verdicts.ts";

/** What the browser keeps under the one name that GoodPlay uses. */
const KEY = "goodplay.taste";
let kept: Map<string, string>;
let isFull: boolean;
let store: typeof import("../app/taste/store.ts");

/** Every test opens the page anew, in a browser that has nothing but its storage. */
beforeEach(async () => {
  [kept, isFull] = [new Map(), false];
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (isFull) throw new DOMException("full", "QuotaExceededError");
      kept.set(key, value);
    },
    removeItem: (key: string) => kept.delete(key),
  });
  await open();
});
afterEach(() => vi.unstubAllGlobals());

async function open() {
  vi.resetModules();
  store = await import("../app/taste/store.ts");
}

const [celeste, rust] = [{ id: 7, name: "Celeste" }, { id: 9, name: "Rust" }];
const said = ({ games }: TasteForm) => games.map(({ id, verdict }) => [id, verdict]);

describe("taking turns", () => {
  async function withLock(request: unknown) {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { locks: { request } });
    await open();
  }

  async function stopTab() {
    const grants: (() => void)[] = [];
    await withLock((_name: string, run: () => void) => new Promise<void>((done) => {
      grants.push(() => { run(); done(); });
    }));
    vi.useFakeTimers();
    return () => {
      for (const grant of grants.splice(0)) grant();
    };
  }
  afterEach(() => vi.useRealTimers());

  async function pressBeforeTimeout() {
    void store.ownList.turn(() => {});
    await vi.advanceTimersByTimeAsync(300);
    store.sayWord(celeste, "loved");
    await vi.advanceTimersByTimeAsync(300);
  }

  test("a later opinion wins after the first timeout", async () => {
    await stopTab();
    await pressBeforeTimeout();
    store.sayWord(celeste, "no");
    await vi.advanceTimersByTimeAsync(600);
    expect(said(store.formNow())).toEqual([[7, "no"]]);
  });

  test("Ctrl+Z after the first timeout takes back the press", async () => {
    await stopTab();
    await pressBeforeTimeout();
    void store.undo();
    await vi.advanceTimersByTimeAsync(600);
    expect(said(store.formNow())).toEqual([]);
  });

  test("signing out after the first timeout keeps the word waiting", async () => {
    await stopTab();
    const list = store.ownList;
    list.join();
    list.receive({ account: "mine", revision: 1, now: Date.now(), states: true, form: EMPTY_FORM }, list.state.link!, { games: [], states: [], traits: [], forget: null });
    await pressBeforeTimeout();
    void list.turn(() => list.leave("out"));
    await vi.advanceTimersByTimeAsync(600);
    expect(said(store.formNow())).toEqual([]);
    expect(list.state.link).toMatchObject({ is: "ended", waiting: { games: [{ id: 7 }] } });
  });

  test("nested turns go last, a throw affects only its own turn and late grants restore locking", async () => {
    const grant = await stopTab();
    const { turn } = store.ownList;
    const ran: string[] = [];
    const first = turn(() => {
      ran.push("first");
      void turn(() => ran.push("nested"));
    });
    const failed = turn(() => { ran.push("second"); throw new Error("second"); });
    const last = turn(() => ran.push("third"));
    const results = Promise.allSettled([first, failed, last]);
    await vi.advanceTimersByTimeAsync(500);
    expect((await results).map(({ status }) => status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    grant();
    const next = turn(() => ran.push("next"));
    expect(ran).toEqual(["first", "second", "third", "nested"]);
    grant();
    expect(await next).toBe(5);
  });

  test("hiding, the timeout and late grants together apply presses only once", async () => {
    const grant = await stopTab();
    vi.stubGlobal("requestAnimationFrame", () => 0);
    store.sayWord(celeste, "loved");
    store.sayWord(rust, "fine");
    store.ownList.finishPresses();
    const before = store.ownList.state;
    expect(said(before.form)).toEqual([[7, "loved"], [9, "fine"]]);
    await vi.advanceTimersByTimeAsync(500);
    grant();
    expect(store.ownList.state).toBe(before);
  });

  test("a refused lock still lets the page keep a word", async () => {
    await withLock(() => Promise.reject(new DOMException("blocked", "SecurityError")));
    isFull = true;
    await store.ownList.say(celeste, "loved");
    expect(store.ownList.state.lost).toBe(true);
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
  });

  test("a stopped tab costs half a second once, and a late grant changes nothing", async () => {
    const grant = await stopTab();
    const change = vi.fn<() => boolean>(() => true);
    const first = store.ownList.turn(change);
    await vi.advanceTimersByTimeAsync(499);
    expect(change).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(change).toHaveBeenCalledTimes(1);
    expect(await first).toBe(true);
    expect(await store.ownList.turn(change)).toBe(true);
    grant();
    expect(change).toHaveBeenCalledTimes(2);
  });

  test("an error inside the lock propagates without repeating the change", async () => {
    await withLock(async (_name: string, run: () => void) => run());
    const change = vi.fn<() => never>(() => { throw new Error("failed change"); });
    await expect(store.ownList.turn(change)).rejects.toThrow("failed change");
    expect(change).toHaveBeenCalledTimes(1);
  });
});

describe("what somebody says", () => {
  test("is kept in this browser, with the name", async () => {
    store.sayWord(celeste, "loved");
    expect(JSON.parse(kept.get(KEY)!)).toMatchObject({ goodplay: "taste", version: FORM_VERSION, games: [{ id: 7, name: "Celeste", verdict: "loved" }] });
    expect([...kept.keys()]).toEqual([KEY]);
    await open();
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
  });

  test("a browser without Web Locks still keeps a guest list across reloads", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {});
    await open();
    store.sayWord(celeste, "loved");
    await open();
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
  });

  test("the same word again takes it back, and another one takes its place", () => {
    store.sayWord(celeste, "loved");
    store.sayWord(celeste, "fine");
    expect(said(store.formNow())).toEqual([[7, "fine"]]);
    store.sayWord(celeste, "fine");
    expect(store.formNow().games).toEqual([]);
  });

  test("a storage with something else in it counts as empty", async () => {
    for (const other of ["{", "[]", "null", JSON.stringify({ goodplay: "taste", version: 99, games: [] })]) {
      kept.set(KEY, other);
      await open();
      expect(store.formNow()).toEqual(EMPTY_FORM);
    }
  });

  test("still counts on this page when the browser keeps nothing", () => {
    isFull = true;
    store.sayWord(celeste, "loved");
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
    expect(kept.size).toBe(0);
  });
});

describe("the two things about a game", () => {
  const of = (id: number) => [store.ownList.state.verdicts.get(id), store.ownList.state.states.get(id)];

  test("are said apart, and each is there when the page is opened again", async () => {
    store.sayOpinion(celeste, "loved");
    store.sayState(celeste, "playing");
    store.sayState(rust, "finished");
    await open();
    expect([of(7), of(9)]).toEqual([["loved", "playing"], [undefined, "finished"]]);
    store.sayState(celeste, "finished");
    store.sayOpinion(celeste, "fine");
    expect(of(7)).toEqual(["fine", "finished"]);
  });

  test("the same word again takes back that one alone, and so does null", () => {
    store.sayOpinion(celeste, "loved");
    store.sayState(celeste, "playing");
    store.sayState(celeste, "playing");
    expect(of(7)).toEqual(["loved", undefined]);
    store.sayState(celeste, "want");
    store.sayOpinion(celeste, null);
    expect(of(7)).toEqual(["want", "want"]);
    // There is no opinion, and what they want to play isn't one.
    store.sayOpinion(celeste, null);
    expect(of(7)).toEqual(["want", "want"]);
    store.sayState(celeste, null);
    expect(store.formNow()).toEqual(EMPTY_FORM);
    expect([...kept.keys()]).toEqual([]);
  });

  test("the note says which one it was, and undo goes back through both", () => {
    store.sayWord(celeste, "want");
    expect(store.ownList.state.step).toMatchObject({ says: "Want to play", verdict: "want", state: "want" });
    store.sayState(celeste, "stopped");
    expect(store.ownList.state.step).toMatchObject({ says: "Stopped", about: "Celeste", verdict: null, state: "stopped" });
    store.undo();
    expect(of(7)).toEqual(["want", "want"]);
    store.undo();
    expect(store.formNow()).toEqual(EMPTY_FORM);
  });
});

describe("taking it back", () => {
  test("goes step by step, also over a word that was taken out", () => {
    const fear = { key: "feel.fear", text: "fear" };
    store.sayWord(celeste, "loved");
    turnWord(fear, store.ownList);
    expect(store.formNow().traits).toEqual({ "feel.fear": "either" });
    store.sayWord(rust, "no");
    store.undo();
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
    store.undo();
    expect(store.formNow().traits).toEqual({});
    store.undo();
    store.undo();
    expect(store.formNow()).toEqual(EMPTY_FORM);
  });

  test("a word that was taken out can come back later, too", () => {
    const fear = { key: "feel.fear", text: "fear" };
    turnWord(fear, store.ownList);
    store.sayWord(celeste, "loved");
    turnWord(fear, store.ownList);
    expect(store.formNow().traits).toEqual({});
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
  });
});

test("a fresh catalog cannot inherit an opinion, a state or waiting account changes", async () => {
  store.sayWord(celeste, "loved");
  const visit = async (catalog: string) => {
    vi.stubGlobal("document", { documentElement: { dataset: { catalog } } });
    await open();
  };
  await visit("first");
  expect(store.formNow().games).toEqual([]);
  store.sayWord(celeste, "loved");
  store.sayWord(celeste, "played");
  store.ownList.join();
  await visit("second");
  expect(store.ownList.state.verdicts.size).toBe(0);
  expect(store.ownList.state.states.size).toBe(0);
  expect(store.ownList.state.link).toBeNull();
  await visit("first");
  expect(store.ownList.state.verdicts.get(celeste.id)).toBe("loved");
});

test.each([false, true])("the original catalog keeps the same list in old and new tabs, signed in: %s", async (signedIn) => {
  const older = store;
  if (signedIn) {
    older.ownList.join();
    older.ownList.receive({ account: "mine", revision: 1, now: Date.now(), states: true, form: EMPTY_FORM }, { is: "joining", left: null }, { games: [], states: [], traits: [], forget: null });
  }
  older.sayWord(celeste, "loved");
  older.sayWord(celeste, "playing");
  const before = older.ownList.state;
  vi.stubGlobal("document", { documentElement: { dataset: { catalog: "" } } });
  await open();
  expect(store.ownList.state.form).toEqual(before.form);
  expect(store.ownList.state.link).toEqual(before.link);
  older.sayWord(rust, "loved");
  store.ownList.reread(KEY);
  expect(store.ownList.state.verdicts.get(9)).toBe("loved");
  store.sayWord(rust, "finished");
  older.ownList.reread("goodplay.states");
  expect(older.ownList.state.states.get(9)).toBe("finished");
  const link = older.ownList.state.link;
  const waiting = link?.is === "in" ? link.waiting : null;
  expect(waiting?.games.map(({ id }) => id)).toEqual(signedIn ? [7, 9] : undefined);
  expect(waiting?.states.map(({ id }) => id)).toEqual(signedIn ? [7, 9] : undefined);
});

test.each(["", ".new"])("an outage still shows the last list in this browser (%s)", async (catalog) => {
  vi.stubGlobal("document", { documentElement: { dataset: { catalog } } });
  await open();
  store.sayWord(celeste, "loved");
  vi.stubGlobal("document", { documentElement: { dataset: { catalog: "unavailable" } } });
  await open();
  expect(store.ownList.state.verdicts.get(7)).toBe("loved");
  store.sayWord(rust, "finished");
  vi.stubGlobal("document", { documentElement: { dataset: { catalog } } });
  await open();
  expect(store.ownList.state.states.get(9)).toBe("finished");
});
