import { expect, test, vi } from "vitest";
import { answers } from "../cli/container.ts";

test("a broken probe body counts as a missed answer", async ({ onTestFinished }) => {
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal("fetch", async () => ({ ok: true, text: async () => { throw new Error("closed"); } }));
  expect(await answers("/ready")).toBe(false);
});
