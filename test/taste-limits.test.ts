import { beforeEach, expect, test, vi } from "vitest";
import { calculate, isBusyFor } from "../app/calculating/ask.server.ts";
import { action } from "../app/routes/taste.ts";
import { EMPTY_FORM, MOST_GAMES } from "../core/taste/verdicts.ts";

// Only what reaches the workers counts here, so there are none, and no database is asked.
vi.mock("../app/calculating/ask.server.ts", () => ({ calculate: vi.fn<() => Promise<unknown>>(async () => null), isBusyFor: vi.fn<() => boolean>(() => false), TRY_AGAIN_AFTER: 2, visitorOf: () => ({}) }));
vi.mock("../app/database.server.ts", () => ({ sql: null, sameCatalog: async () => true }));
beforeEach(() => vi.clearAllMocks());

/** Sends a body that tells whether anybody read it. */
async function ask(body: string, headers: Record<string, string> = {}, what = "ask") {
  let isRead = false;
  const stream = new ReadableStream({
    pull(controller) {
      isRead = true;
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  }, { highWaterMark: 0 });
  const request = new Request("http://localhost/taste/ask", { method: "POST", headers, body: stream, duplex: "half" } as RequestInit);
  const { status } = await action({ request, params: { what } } as unknown as Parameters<typeof action>[0]);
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
  expect(calculate).not.toHaveBeenCalled();
});

test("the longest list that somebody can have gets through, with an opinion and a state for each game", async () => {
  const said = many(MOST_GAMES).map((index) => ({ id: 900_000_000 + index, at: 1_798_199_907_430 }));
  const form = { ...EMPTY_FORM, games: said.map((one) => ({ ...one, verdict: "loved" })), states: said.map((one) => ({ ...one, state: "finished" })) };
  expect((await ask(JSON.stringify({ form, count: 1, passed: said.map(({ id }) => id).slice(0, 400) }))).status).toBe(200);
});

test("nothing is read while the queue is full", async () => {
  vi.mocked(isBusyFor).mockReturnValueOnce(true);
  expect(await ask(JSON.stringify({ form: EMPTY_FORM }))).toEqual({ status: 503, isRead: false });
  // This one needs no worker. For a single letter it doesn't even ask the database.
  vi.mocked(isBusyFor).mockReturnValueOnce(true);
  expect((await ask(JSON.stringify({ form: EMPTY_FORM, text: "a" }), {}, "named")).status).toBe(200);
});

test("no more games are asked about, or looked at, than fit on a table", async () => {
  expect((await ask(JSON.stringify({ form: EMPTY_FORM, count: 100_000, table: many(1000), passed: many(1000) }))).status).toBe(200);
  const { count, table, passed } = vi.mocked(calculate<"ask">).mock.calls[0]![1];
  expect([count, table.length, passed.length]).toEqual([24, 24, 400]);
});
