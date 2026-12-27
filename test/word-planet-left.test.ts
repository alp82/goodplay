import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Change } from "../app/word-planet/change.ts";
import { Book } from "../app/word-planet/book.ts";
import { Left } from "../app/word-planet/left.ts";
import { Travel } from "../app/word-planet/travel.ts";
import type { Play } from "../app/word-planet/play.ts";
import { wordAt } from "../app/word-planet/words.ts";
import { IN_TOWER, NONE, readWordFile, writeWordFile } from "../core/word-planet/address.ts";

// It comes late, and by then these tests have a window of their own.
await import("../app/word-planet/own.ts");

/** A planet of two words. The first number is how many games the first one has. */
function fileOf(...counts: [number, number]) {
  const places = Uint32Array.from([10, 11, 12]);
  return writeWordFile({ places, counts: Uint16Array.from(counts), best: new Uint16Array(2 * IN_TOWER).fill(NONE), colors: new Uint8Array(9) });
}

/** The planet, whose server answers when the test says so. `missed` is what the line said when it came, and that answer never did. */
function planet(missed = "") {
  const asked: { filter: string; answers: (counts: [number, number]) => void; fails: (status?: number) => void }[] = [];
  vi.stubGlobal("fetch", (address: string, { signal }: { signal?: AbortSignal } = {}) => new Promise<Response>((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason as Error));
    const url = new URL(address, "http://localhost");
    if (url.pathname.includes("/wall/")) return resolve(Response.json([]));
    asked.push({
      filter: url.searchParams.getAll("more").join("+"),
      answers: (counts) => resolve(new Response(new Uint8Array(fileOf(...counts)))),
      fails: (status) => (status ? resolve(new Response(null, { status })) : reject(new TypeError("Failed to fetch"))),
    });
  }));
  let isGone = false;
  const element = { inert: false, toggleAttribute: (_: string, is: boolean) => (isGone = is) } as unknown as HTMLElement;
  const others = vi.fn<() => void>();
  const own = new Left({ element, map: "map-1.bin", onOther: others });
  const [book, travel] = [new Book(readWordFile(new Uint8Array(fileOf(9, 9)).buffer), own.wall), new Travel(false)];
  const middle = wordAt("make.farming")!;
  own.begins({ filter: missed, pc: null }, null, book);
  own.shows({ play: { travel, glass: { soon: () => {}, covers: {} } as unknown as Play["glass"] }, book, change: { open: null, middle, comes: () => {} } as unknown as Change }, null);
  let now = 0;
  return {
    own, others, asked,
    /** One picture. Gives how many games the first word has in it, or null when there is nothing to see. */
    async picture() {
      await vi.advanceTimersByTimeAsync(20);
      travel.tick((now += 1000), () => ({ x: 0, y: 0, r: 1 }));
      travel.ends(() => ({ of: new Map(), end: 1 }));
      return isGone ? null : book.count(0);
    },
    newest: () => asked.at(-1)!,
  };
}

describe("what the line leaves on the planet of words", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("document", { querySelector: () => ({}) });
    const online = new EventTarget();
    vi.stubGlobal("addEventListener", online.addEventListener.bind(online));
    vi.stubGlobal("dispatchEvent", online.dispatchEvent.bind(online));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("stays as it was until the answer is there, and goes back to all games without asking", async () => {
    const { own, asked, picture, newest } = planet();
    void own.only({ filter: "more=one", pc: null });
    expect(await picture()).toBe(9);
    newest().answers([5, 0]);
    expect(await picture()).toBe(5);
    void own.only({ filter: "", pc: null });
    expect([await picture(), asked.length]).toEqual([9, 1]);
  });
  test.each([[503], [undefined]])("isn't the games of before when the answer doesn't come (%s), and the same is asked for again", async (status) => {
    const { own, asked, picture, newest } = planet();
    void own.only({ filter: "more=one", pc: null });
    await picture();
    newest().fails(status);
    expect(await picture()).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(asked.map(({ filter }) => filter)).toEqual(["one", "one"]);
    newest().fails(status);
    expect(await picture()).toBeNull();
    dispatchEvent(new Event("online"));
    expect(await picture()).toBeNull();
    expect(asked, "Back online it doesn't wait any longer").toHaveLength(3);
    newest().answers([4, 0]);
    expect(await picture()).toBe(4);
  });
  test("is never what was chosen before, under the name of what is chosen now", async () => {
    const { own, asked, picture, newest } = planet();
    void own.only({ filter: "more=one", pc: null });
    await vi.advanceTimersByTimeAsync(1);
    newest().answers([5, 0]);
    // It has its answer, and waits for the next picture.
    await vi.advanceTimersByTimeAsync(1);
    void own.only({ filter: "more=two", pc: null });
    await vi.advanceTimersByTimeAsync(1);
    newest().fails(503);
    expect(await picture()).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(asked.map(({ filter }) => filter)).toEqual(["one", "two", "two"]);
    newest().answers([3, 0]);
    expect(await picture()).toBe(3);
  });
  test("comes back at once when somebody takes back what doesn't come", async () => {
    const { own, asked, picture, newest } = planet();
    void own.only({ filter: "more=one", pc: null });
    await vi.advanceTimersByTimeAsync(1);
    newest().answers([5, 0]);
    expect(await picture()).toBe(5);
    void own.only({ filter: "more=two", pc: null });
    await vi.advanceTimersByTimeAsync(1);
    newest().fails();
    expect(await picture()).toBeNull();
    void own.only({ filter: "more=one", pc: null });
    expect([await picture(), asked.length]).toEqual([5, 2]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked, "Nobody waits for the other one any more").toHaveLength(2);
  });
  test("is nothing where no game fits, and there again with the next answer", async () => {
    const { own, picture, newest } = planet();
    void own.only({ filter: "more=one", pc: null });
    await vi.advanceTimersByTimeAsync(1);
    newest().answers([0, 0]);
    expect(await picture()).toBeNull();
    void own.only({ filter: "more=two", pc: null });
    await vi.advanceTimersByTimeAsync(1);
    newest().answers([2, 1]);
    expect(await picture()).toBe(2);
  });
  test("comes later when the first answer didn't, and nobody sees all games until then", async () => {
    const { picture, newest } = planet("more=one");
    expect(await picture()).toBeNull();
    newest().fails();
    expect(await picture()).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    newest().answers([6, 0]);
    expect(await picture()).toBe(6);
  });
  test("waits for the page to begin anew when the games have other numbers", async () => {
    const { own, others, asked, picture, newest } = planet();
    void own.only({ filter: "more=one", pc: null });
    await vi.advanceTimersByTimeAsync(1);
    newest().fails(409);
    await picture();
    await vi.advanceTimersByTimeAsync(20_000);
    expect([others.mock.calls.length, asked.length]).toEqual([1, 1]);
  });

  test("for a computer is asked for in a body, and letting go of it brings all games back without asking", async () => {
    const { own, asked, picture } = planet();
    const pc = { kind: 0, parts: ["a", "b", "c"], computer: { graphics: 1, processor: 2, memory: 8 } };
    const posts: { address: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (address: string, { body }: RequestInit) => {
      posts.push({ address, body: JSON.parse(body as string) });
      return Response.json(Buffer.from(fileOf(4, 0)).toString("base64"));
    });
    void own.only({ filter: "more=one", pc });
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await picture()).toBe(4);
    expect(posts).toEqual([{ address: "/computer/words?&more=one&map=map-1.bin", body: pc.computer }]);
    void own.only({ filter: "", pc: null });
    expect([await picture(), asked.length, posts.length]).toEqual([9, 0, 1]);
  });
});
