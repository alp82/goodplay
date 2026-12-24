import { threadId, Worker } from "node:worker_threads";
import { afterEach, describe, expect, test, vi } from "vitest";
import { type Asking, Crew, type CrewOptions, type NoAnswer } from "../app/calculating/crew.ts";
import type { Told } from "./support/made-up-worker.ts";

const FILE = new URL("support/made-up-worker.ts", import.meta.url);
const crews: Crew[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(crews.splice(0).map((crew) => crew.close()));
});

/** One worker that is ready, unless a test says otherwise. */
async function crewOf(options: Partial<CrewOptions> = {}, file = FILE) {
  const crew = new Crew(file, { workers: 1, waiting: 8, patience: 60_000, ...options });
  crews.push(crew);
  const ask = (told: Told, asking?: Asking) => crew.ask(told, asking);
  if (file === FILE) await ask({ do: "tell where" });
  return { crew, ask, where: (asking?: Asking) => ask({ do: "tell where" }, asking) };
}
const reasonOf = (asked: Promise<unknown>) => asked.then(() => "It was answered", (error: NoAnswer) => error.name);

/** Keeps a worker busy until the test lets go. */
async function occupy(ask: (told: Told, asking?: Asking) => Promise<unknown>, asking?: Asking) {
  const until = new Int32Array(new SharedArrayBuffer(8));
  const answer = ask({ do: "work", until }, asking);
  answer.catch(() => {});
  await vi.waitFor(() => expect(Atomics.load(until, 1)).toBe(1), { timeout: 10_000, interval: 1 });
  return { answer, letGo: () => void (Atomics.store(until, 0, 1), Atomics.notify(until, 0)) };
}

describe("a question", () => {
  test("is worked out in another thread, and this one goes on meanwhile", async () => {
    const { ask, where } = await crewOf();
    expect(await where()).not.toBe(threadId);
    // The worker hears nothing until this thread lets it go. In one thread, neither would ever go on.
    const { answer, letGo } = await occupy(ask);
    letGo();
    expect(await answer).toBe("done");
  });

  test("that takes long holds up one worker, and the other answers", async () => {
    const { ask, where } = await crewOf({ workers: 2 });
    const { answer, letGo } = await occupy(ask);
    for (let count = 0; count < 5; count += 1) expect(await where()).toEqual(expect.any(Number));
    letGo();
    await answer;
  });

  test("is turned away at once when the queue is full, and the others are answered in their turn", async () => {
    const { crew, ask, where } = await crewOf({ waiting: 2 });
    const { answer, letGo } = await occupy(ask);
    const waiting = [where(), where()];
    expect(crew.isFullFor("")).toBe(true);
    // Nobody has let go yet, so this doesn't wait for anybody.
    expect(await reasonOf(where())).toBe("Busy");
    letGo();
    expect(await Promise.all([answer, ...waiting])).toHaveLength(3);
    expect(crew.isFullFor("")).toBe(false);
  });

  test("whose answer is for all visitors goes first, also when the queue is full", async () => {
    const { ask, where } = await crewOf({ waiting: 2 });
    const { answer, letGo } = await occupy(ask);
    const order: string[] = [];
    const waiting = [where().then(() => order.push("one")), where().then(() => order.push("two")), where({ isForAll: true }).then(() => order.push("for all"))];
    letGo();
    await Promise.all([answer, ...waiting]);
    expect(order).toEqual(["for all", "one", "two"]);
  });

  test("that fails says why with one word, and never what it was about", async () => {
    const { ask, where } = await crewOf();
    const before = await where();
    const error = await ask({ do: "fail" }).catch((reason: NoAnswer) => reason) as NoAnswer;
    expect(error).toMatchObject({ name: "TypeError", isPassing: false });
    expect(`${error.stack} ${JSON.stringify(error, Object.getOwnPropertyNames(error))}`).not.toMatch(/4711|query/);
    expect(await where()).toBe(before);
  });
});

describe("a network that asks for much", () => {
  /** The only worker is busy for the first network, which has every place of the queue as well. */
  async function crowded(places: number) {
    const { crew, ask, where } = await crewOf({ waiting: places });
    const { answer, letGo } = await occupy(ask, { from: "first" });
    const order: string[] = [];
    const come = (from: string, name: string) => reasonOf(where({ from }).then(() => order.push(name)));
    const theirs = Array.from({ length: places }, (_, at) => come("first", `first ${at + 1}`));
    return { crew, come, theirs, order, letGo: async () => (letGo(), await answer, void (await Promise.all(theirs))) };
  }

  test("may have every place while nobody else asks, as somebody with many tabs does", async () => {
    const { crew, come, theirs, order, letGo } = await crowded(4);
    expect(crew.isFullFor("first")).toBe(true);
    expect(await come("first", "one too many")).toBe("Busy");
    await letGo();
    expect(new Set(await Promise.all(theirs))).toEqual(new Set(["It was answered"]));
    expect(order).toEqual(["first 1", "first 2", "first 3", "first 4"]);
  });

  test("gives its last place to somebody from another one, who comes next", async () => {
    const { crew, come, theirs, order, letGo } = await crowded(4);
    expect(crew.isFullFor("second")).toBe(false);
    const other = come("second", "second");
    // Nobody has let go yet, so this doesn't wait for anybody.
    expect(await theirs[3]).toBe("Busy");
    await letGo();
    expect(await other).toBe("It was answered");
    expect(order).toEqual(["second", "first 1", "first 2", "first 3"]);
  });

  test("gives up places until all have as many, and gets none back by asking again", async () => {
    const { come, theirs, letGo } = await crowded(4);
    const others = [come("second", "second 1"), come("second", "second 2")];
    expect(await Promise.all([come("second", "second 3"), come("first", "again"), theirs[2], theirs[3]])).toEqual(["Busy", "Busy", "Busy", "Busy"]);
    await letGo();
    expect(await Promise.all([...others, theirs[0], theirs[1]])).toEqual(Array.from({ length: 4 }, () => "It was answered"));
  });

  test("still gets every second turn while another one asks again and again", async () => {
    const { come, order, letGo } = await crowded(4);
    const again = (async () => {
      for (const time of [1, 2, 3, 4]) await come("second", `second ${time}`);
    })();
    await letGo();
    await again;
    expect(order).toEqual(["second 1", "first 1", "second 2", "first 2", "second 3", "first 3", "second 4"]);
  });

  test("isn't named to the worker", async () => {
    const { where } = await crewOf();
    const told = vi.spyOn(Worker.prototype, "postMessage");
    await where({ from: "203.0.113.7" });
    expect(told.mock.calls).toEqual([[{ question: { do: "tell where" } }]]);
  });
});

describe("a visitor who leaves", () => {
  test("frees the place where they waited", async () => {
    const { crew, ask, where } = await crewOf({ waiting: 1 });
    const { answer, letGo } = await occupy(ask);
    const visitor = new AbortController();
    const theirs = reasonOf(where({ signal: visitor.signal }));
    expect(crew.isFullFor("")).toBe(true);
    visitor.abort();
    expect(await theirs).toBe("Left");
    expect(crew.isFullFor("")).toBe(false);
    const next = where();
    letGo();
    await answer;
    expect(await next).toEqual(expect.any(Number));
  });

  test("frees the worker that was at their question", async () => {
    const { ask, where } = await crewOf();
    const before = await where();
    const visitor = new AbortController();
    const theirs = reasonOf(ask({ do: "wait to be stopped" }, { signal: visitor.signal }));
    const next = where();
    visitor.abort();
    expect(await theirs).toBe("Left");
    expect(await next).toBe(before);
  });

  test("who is gone already takes no place", async () => {
    const { where } = await crewOf();
    expect(await reasonOf(where({ signal: AbortSignal.abort() }))).toBe("Left");
    expect(await where()).toEqual(expect.any(Number));
  });
});

describe("a worker that is gone", () => {
  test.for([["end", "ended by itself"], ["crash", "RangeError"]] as const)("is replaced, and its question is answered: %s", async ([way, why]) => {
    const onDeath = vi.fn<(why: string) => void>();
    const { ask, where } = await crewOf({ onDeath });
    const before = await where();
    const printed = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const [theirs, next] = [reasonOf(ask({ do: way })), where()];
    expect(await theirs).toBe("WorkerDied");
    // Whoever waited behind it notices nothing.
    expect(await next).not.toBe(before);
    expect(onDeath.mock.calls).toEqual([[why]]);
    expect(printed).not.toHaveBeenCalled();
  });

  test("because it took too long is replaced", async () => {
    const onDeath = vi.fn<(why: string) => void>();
    const { ask, where } = await crewOf({ patience: 400, onDeath });
    const before = await where();
    const { answer } = await occupy(ask);
    await expect(answer).rejects.toMatchObject({ name: "TookTooLong", isPassing: true });
    expect(await where()).not.toBe(before);
    expect(onDeath.mock.calls).toEqual([["TookTooLong"]]);
  });

  test("is replaced also when nobody waits for it any more", async () => {
    const onDeath = vi.fn<(why: string) => void>();
    const { ask, where } = await crewOf({ patience: 400, onDeath });
    const visitor = new AbortController();
    const { answer } = await occupy(ask, { signal: visitor.signal });
    visitor.abort();
    expect(await reasonOf(answer)).toBe("Left");
    await vi.waitFor(() => expect(onDeath).toHaveBeenCalledWith("TookTooLong"), { timeout: 10_000 });
    expect(await where()).toEqual(expect.any(Number));
  });

  test("before it was ever ready isn't replaced again and again", async () => {
    const onDeath = vi.fn<(why: string) => void>();
    const { ask } = await crewOf({ patience: 400, onDeath }, new URL("data:text/javascript,throw new SyntaxError('no')"));
    expect(await reasonOf(ask({ do: "tell where" }))).toBe("TookTooLong");
    // On a busy computer it takes a worker longer than that to begin at all.
    await vi.waitFor(() => expect(onDeath).toHaveBeenCalled(), { timeout: 10_000 });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(onDeath.mock.calls).toEqual([["SyntaxError"]]);
  });

  test("because its code has changed finishes first what it does", async () => {
    const onDeath = vi.fn<(why: string) => void>();
    const { crew, ask, where } = await crewOf({ onDeath });
    const before = await where();
    const { answer, letGo } = await occupy(ask);
    crew.renew();
    letGo();
    expect(await answer).toBe("done");
    expect(await where()).not.toBe(before);
    expect(onDeath).not.toHaveBeenCalled();
  });

  test("is told once to end, however many files have changed", async () => {
    const terminate = vi.spyOn(Worker.prototype, "terminate");
    const { crew } = await crewOf();
    for (let file = 0; file < 20; file += 1) crew.renew();
    expect(terminate).toHaveBeenCalledTimes(1);
  });
});
