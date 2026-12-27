import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { LettersFile } from "../app/word-planet/paint/letters.ts";
import { bringInk } from "../app/word-planet/paint/workers.ts";

vi.mock("../app/word-planet/files.ts", () => ({ WORKER_FILE: "worker" }));

class Unavailable extends EventTarget {
  postMessage = vi.fn<() => void>();
  terminate() {}
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", Unavailable);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a worker that fails before its pictures arrive is never sent the letters", async () => {
  const wait = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", () => wait.promise.then((response) => response.clone()));
  const worker = new Unavailable();
  const result = bringInk(worker as unknown as Worker, {} as LettersFile, ["one", "two"]).catch(() => "failed");
  worker.dispatchEvent(new Event("error"));
  wait.resolve(new Response());
  await vi.advanceTimersByTimeAsync(1);
  expect(worker.postMessage).not.toHaveBeenCalled();
  expect(await Promise.race([result, "pending"])).toBe("failed");
});

test("a silent worker gives back the channel and the page", async () => {
  const close = vi.spyOn(MessagePort.prototype, "close");
  const result = bringInk(new Unavailable() as unknown as Worker, {} as LettersFile, []).catch(() => "failed");
  await vi.advanceTimersByTimeAsync(30_000);
  expect(await Promise.race([result, "pending"])).toBe("failed");
  expect(close).toHaveBeenCalled();
});

test("failed shader linking after the downloads releases the whole pool and context", async () => {
  const { withWorkers } = await import("../app/word-planet/paint/workers.ts");
  const terminate = vi.spyOn(Unavailable.prototype, "terminate");
  const loseContext = vi.fn<() => void>();
  const gl = { isContextLost: () => false, getExtension: () => ({ loseContext }) } as unknown as WebGL2RenderingContext;
  await expect(withWorkers(gl, async () => {
    await Promise.resolve();
    throw new Error("link");
  })).rejects.toThrow("link");
  expect(terminate).toHaveBeenCalledTimes(3);
  expect(loseContext).toHaveBeenCalledOnce();
});

test("a worker that cannot be constructed releases the ones that started", async () => {
  const { withWorkers } = await import("../app/word-planet/paint/workers.ts");
  const terminate = vi.spyOn(Unavailable.prototype, "terminate");
  let started = 0;
  vi.stubGlobal("Worker", class extends Unavailable {
    constructor() {
      super();
      if (++started === 2) throw new Error("worker");
    }
  });
  const gl = { isContextLost: () => false, getExtension: () => null } as unknown as WebGL2RenderingContext;
  await expect(withWorkers(gl, async () => {})).rejects.toThrow("worker");
  expect(terminate).toHaveBeenCalledOnce();
});
