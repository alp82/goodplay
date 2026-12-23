import { describe, expect, test } from "vitest";
import { readJson } from "../app/read-json.server.ts";

const MOST = 1000;
const PIECE = 100;

/** A request whose body comes in pieces, and what has become of it. */
function send(pieces: Iterable<string | Uint8Array<ArrayBuffer>>, headers: Record<string, string> = {}) {
  const seen = { read: 0, isDropped: false };
  const next = pieces[Symbol.iterator]();
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const { value, done } = next.next();
      if (done) return controller.close();
      seen.read += 1;
      controller.enqueue(typeof value === "string" ? new TextEncoder().encode(value) : value);
    },
    cancel: () => void (seen.isDropped = true),
  }, { highWaterMark: 0 });
  return { seen, request: new Request("http://localhost/", { method: "POST", headers, body, duplex: "half" } as RequestInit) };
}
/** Ten times as much as is allowed. */
function* tooMuch() {
  for (let bytes = 0; bytes < 10 * MOST; bytes += PIECE) yield "x".repeat(PIECE);
}

describe("a body that is too long", () => {
  test.for([["says nothing about its length", {}], ["says that it is short", { "content-length": "10" }]] as const)("is dropped at the limit when it %s", async ([, headers]) => {
    const { request, seen } = send(tooMuch(), headers);
    expect(await readJson(request, MOST)).toBeNull();
    expect(seen).toEqual({ read: MOST / PIECE + 1, isDropped: true });
  });

  test("isn't touched when it says so itself", async () => {
    const { request, seen } = send(tooMuch(), { "content-length": String(MOST + 1) });
    expect(await readJson(request, MOST)).toBeNull();
    expect(seen.read).toBe(0);
  });
});

test("a body is read whole, also when a letter comes in two pieces", async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({ name: "Pokémon" }));
  const cut = bytes.indexOf(0xc3) + 1;
  expect(await readJson(send([bytes.slice(0, cut), bytes.slice(cut)]).request, MOST)).toEqual({ name: "Pokémon" });
});

test("what isn't JSON is nothing", async () => {
  expect(await readJson(send(["{"]).request, MOST)).toBeNull();
  expect(await readJson(new Request("http://localhost/", { method: "POST" }), MOST)).toBeNull();
});
