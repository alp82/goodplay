import { expect, test, vi } from "vitest";
import { logFailure, logLine } from "../core/log.ts";

function said(work: () => void): string {
  const lines: unknown[] = [];
  const spies = (["log", "error"] as const).map((name) => vi.spyOn(console, name).mockImplementation((line) => void lines.push(line)));
  work();
  for (const spy of spies) spy.mockRestore();
  return lines.join("\n");
}

function breaks(message: string, code?: string): Error {
  return Object.assign(new TypeError(message), code !== undefined && { code });
}

test("every line begins with its time", () => {
  expect(said(() => logLine("GET / 200 3 ms"))).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z GET \/ 200 3 ms$/);
});

test("a failure is logged with its kind, its code and its place, and never with what it says", () => {
  expect(said(() => logFailure("A page", breaks("somebody@example.com", "57014")))).toMatch(/Z A page failed: TypeError 57014 at breaks \(log\.test\.ts:\d+\)$/);
  // Somebody could write into a search what looks like a line of the stack, or like a code.
  const sly = said(() => logFailure("A page", breaks("x\n    at secret (secret.ts:1:1)\n", "a secret")));
  expect(sly).toMatch(/Z A page failed: TypeError at breaks \(log\.test\.ts:\d+\)$/);
  expect(said(() => logFailure("A page", "a secret"))).toMatch(/Z A page failed: unknown error$/);
  const changed = new Error("a secret");
  expect(changed.stack).toContain("a secret");
  changed.message = "something else";
  expect(said(() => logFailure("A page", changed))).toMatch(/Z A page failed: Error$/);
});
