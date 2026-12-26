import { afterEach, expect, test, vi } from "vitest";
import { answers, untilMigrated } from "../cli/container.ts";
import { pendingMigrations } from "../core/db/migrate.ts";

vi.mock("../core/db/migrate.ts", async (original) => ({ ...await original<typeof import("../core/db/migrate.ts")>(), pendingMigrations: vi.fn<typeof pendingMigrations>() }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

test("a broken probe body counts as a missed answer", async () => {
  vi.stubGlobal("fetch", async () => ({ ok: true, text: async () => { throw new Error("closed"); } }));
  expect(await answers("/ready")).toBe(false);
});

test.each([true, false])("only a restart may pass without confirming migrations (restart %s)", async (restart) => {
  vi.useFakeTimers();
  const check = vi.mocked(pendingMigrations);
  check.mockRejectedValue(Object.assign(new Error(), { code: "ECONNREFUSED" }));
  let passed = false;
  let warming = false;
  const waiting = untilMigrated(restart, () => { warming = true; }).then(() => { passed = true; });
  await vi.advanceTimersByTimeAsync(29_000);
  expect(warming).toBe(false);
  await vi.advanceTimersByTimeAsync(3_000);
  expect(warming).toBe(true);
  expect(passed).toBe(restart);
  check.mockResolvedValue(["next.sql"]);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(passed).toBe(restart);
  check.mockResolvedValue([]);
  await vi.advanceTimersByTimeAsync(1_000);
  await waiting;
  expect(passed).toBe(true);
});
