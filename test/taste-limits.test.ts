import { beforeEach, expect, test, vi } from "vitest";
import { action } from "../app/routes/taste.ts";
import { gamesToAsk } from "../app/taste/answers.server.ts";
import { EMPTY_FORM } from "../core/taste/verdicts.ts";

// Only what reaches the answers counts here, so nothing is worked out and no database is asked.
vi.mock("../app/taste/answers.server.ts", () => ({ gamesToAsk: vi.fn<() => Promise<unknown[]>>(async () => []), describeTaste: async () => null }));
vi.mock("../app/database.server.ts", () => ({ sql: null }));
beforeEach(() => vi.clearAllMocks());

/** Sends a body that tells whether anybody read it. */
async function ask(body: string, headers: Record<string, string> = {}) {
  let isRead = false;
  const stream = new ReadableStream({
    pull(controller) {
      isRead = true;
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  }, { highWaterMark: 0 });
  const request = new Request("http://localhost/taste/ask", { method: "POST", headers, body: stream, duplex: "half" } as RequestInit);
  const { status } = await action({ request, params: { what: "ask" } } as unknown as Parameters<typeof action>[0]);
  return { status, isRead };
}
const many = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

test("a body that says it is too long isn't even read", async () => {
  const body = JSON.stringify({ form: EMPTY_FORM });
  expect(await ask(body, { "content-length": "400001" })).toEqual({ status: 400, isRead: false });
  expect(await ask(body, { "content-length": String(body.length) })).toEqual({ status: 200, isRead: true });
});

test("a body that is too long without saying so is refused", async () => {
  expect((await ask(JSON.stringify({ form: EMPTY_FORM, more: "x".repeat(400_000) }))).status).toBe(400);
  expect(gamesToAsk).not.toHaveBeenCalled();
});

test("no more games are asked about, or looked at, than fit on a table", async () => {
  expect((await ask(JSON.stringify({ form: EMPTY_FORM, count: 100_000, table: many(1000), passed: many(1000) }))).status).toBe(200);
  const { count, table, passed } = vi.mocked(gamesToAsk).mock.calls[0]![2];
  expect([count, table.length, passed.length]).toEqual([24, 24, 400]);
});
