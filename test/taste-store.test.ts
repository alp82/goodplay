import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { EMPTY_FORM, FORM_VERSION, type TasteForm } from "../core/taste/verdicts.ts";

/** What the browser keeps under the one name that Goodplay uses. */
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

describe("what somebody says", () => {
  test("is kept in this browser, with the name, for whoever opens the file", async () => {
    store.sayOf(celeste, "loved");
    expect(JSON.parse(kept.get(KEY)!)).toMatchObject({ goodplay: "taste", version: FORM_VERSION, games: [{ id: 7, name: "Celeste", verdict: "loved" }] });
    expect([...kept.keys()]).toEqual([KEY]);
    await open();
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
  });

  test("the same word again takes it back, and another one takes its place", () => {
    store.sayOf(celeste, "loved");
    store.sayOf(celeste, "fine");
    expect(said(store.formNow())).toEqual([[7, "fine"]]);
    store.sayOf(celeste, "fine");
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
    store.sayOf(celeste, "loved");
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
    expect(kept.size).toBe(0);
  });
});

describe("taking it back", () => {
  test("goes step by step, also over a corrected trait and an opened file", () => {
    store.sayOf(celeste, "loved");
    store.leanOn({ key: "feel.fear", text: "fear" }, "against");
    store.addForm({ ...EMPTY_FORM, games: [{ ...rust, verdict: "no", at: 1 }] });
    expect(said(store.formNow())).toEqual([[9, "no"], [7, "loved"]]);
    store.undo();
    expect(said(store.formNow())).toEqual([[7, "loved"]]);
    store.undo();
    expect(store.formNow().traits).toEqual({});
    store.undo();
    store.undo();
    expect(store.formNow()).toEqual(EMPTY_FORM);
  });

  test("also brings back everything that was forgotten", () => {
    store.sayOf(celeste, "loved");
    const before = kept.get(KEY);
    store.forgetAll();
    // Not an empty list, but nothing at all.
    expect(kept.has(KEY)).toBe(false);
    store.undo();
    expect(kept.get(KEY)).toBe(before);
  });
});
