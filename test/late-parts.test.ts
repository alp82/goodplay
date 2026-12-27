import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { again } from "../app/components/again.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("a part that doesn't come is asked for once more, a moment later", async () => {
  const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("Unable to preload CSS")).mockResolvedValue("part");
  const part = again(load)();
  await vi.advanceTimersByTimeAsync(500);
  expect(load, "Whoever leaves is gone by then").toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(500);
  expect(await part).toBe("part");
});

test("what doesn't come the second time either has failed", async () => {
  const load = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("gone"));
  const part = again(load)().catch((error: Error) => error.message);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(await part).toBe("gone");
  expect(load).toHaveBeenCalledTimes(2);
});
