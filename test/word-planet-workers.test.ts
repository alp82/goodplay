import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { LettersFile } from "../app/word-planet/paint/letters.ts";
import { bringInk } from "../app/word-planet/paint/workers.ts";

vi.mock("../app/word-planet/files.ts", () => ({ WORKER_FILE: "worker" }));

class Unavailable extends EventTarget {
  postMessage = vi.fn();
  terminate = vi.fn();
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
