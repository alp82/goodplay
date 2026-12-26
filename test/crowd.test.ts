import { expect, test } from "vitest";
import { NETWORK_HEADER } from "../app/account/network.ts";
import { receive, withBody } from "../app/body.ts";
import { Crowd, inTurn } from "../app/crowd.server.ts";
import { standInFor } from "../app/stand-in.server.ts";
import { tally } from "../app/tally.server.ts";

const refused = (status: number) => ({ type: "DataWithResponseInit", init: { status, headers: { "Retry-After": "5" } } });
/** An answer that is there when the test says so. */
function waiting() {
  let done!: () => void;
  const made = new Promise<string>((resolve) => (done = () => resolve("here")));
  return { make: () => made, done };
}

test("no more people wait than can be served, and a place is free again when an answer is done", async () => {
  const crowd = new Crowd({ atOnce: 2 });
  const [first, second] = [waiting(), waiting()];
  const [one, two] = [crowd.serve(null, first.make), crowd.serve(null, second.make)];
  await expect(crowd.serve(null, async () => "never")).rejects.toMatchObject({ status: 503 });
  first.done();
  expect(await one).toBe("here");
  expect(await crowd.serve(null, async () => "now there is room")).toBe("now there is room");
  second.done();
  await two;
});

test("one network can't take all places, and others don't notice", async () => {
  const crowd = new Crowd({ atOnce: 10, forOne: 2 });
  const all = [waiting(), waiting()];
  const busy = all.map(({ make }) => crowd.serve("198.51.100.1", make));
  await expect(crowd.serve("198.51.100.1", async () => "never")).rejects.toMatchObject({ status: 429 });
  expect(await crowd.serve("198.51.100.2", async () => "here")).toBe("here");
  for (const { done } of all) done();
  await Promise.all(busy);
  expect(await crowd.serve("198.51.100.1", async () => "here")).toBe("here");
});

test("nobody waits for ever, and the work that goes on keeps its place", async () => {
  const crowd = new Crowd({ atOnce: 1, longest: 20 });
  const slow = waiting();
  await expect(crowd.serve(null, slow.make)).rejects.toMatchObject(refused(503));
  await expect(crowd.serve(null, async () => "never")).rejects.toMatchObject({ status: 503 });
  slow.done();
  await new Promise(setImmediate);
  expect(await crowd.serve(null, async () => "here")).toBe("here");
});

test("a failure is handed on and gives its place back", async () => {
  const crowd = new Crowd({ atOnce: 1 });
  await expect(crowd.serve(null, () => Promise.reject(new Error("broken")))).rejects.toThrow("broken");
  expect(await crowd.serve(null, async () => "here")).toBe("here");
});

test("whoever asks for everything at once waits behind themselves, and others go first", async () => {
  const crowd = new Crowd({ atWork: 3, forOneAtWork: 2 });
  const all = [waiting(), waiting(), waiting()];
  const begun: number[] = [];
  const busy = all.map(({ make }, at) => crowd.serve("198.51.100.1", () => (begun.push(at), make())));
  expect(begun).toEqual([0, 1]);
  expect(await crowd.serve("198.51.100.2", async () => "here")).toBe("here");
  expect(begun).toEqual([0, 1]);
  all[0]!.done();
  await busy[0];
  await new Promise(setImmediate);
  expect(begun).toEqual([0, 1, 2]);
  for (const { done } of all) done();
  await Promise.all(busy);
});

test("nothing is made for somebody who has left the line, and their place is free", async () => {
  const crowd = new Crowd({ atWork: 1, atOnce: 2 });
  const [slow, visitor] = [waiting(), new AbortController()];
  const first = crowd.serve(null, slow.make);
  let isMade = false;
  const second = crowd.serve(null, async () => (isMade = true), visitor.signal);
  visitor.abort();
  await expect(second).rejects.toMatchObject(refused(503));
  const third = crowd.serve(null, async () => "here");
  slow.done();
  expect([await first, await third, isMade]).toEqual(["here", "here", false]);
});

test("who is turned away gets a small page that leads back, and a monitor is always let in", async () => {
  const [slow, headers] = [waiting(), { [NETWORK_HEADER]: "198.51.100.9" }];
  const ask = (path: string, make: () => Promise<Response>) => inTurn(new Request(new URL(path, "https://goodplay.example"), { headers }), make);
  const busy = Array.from({ length: 24 }, () => ask("/games", () => slow.make().then((text) => new Response(text))));
  const answer = await ask("/games", async () => new Response("never"));
  expect([answer.status, answer.headers.get("retry-after"), answer.headers.get("cache-control")]).toEqual([429, "5", "no-store"]);
  expect(await answer.text()).toContain('<a href="">Try again</a>');
  expect(await (await ask("/health", async () => new Response("ok"))).text()).toBe("ok");
  // Looking for a name has a line of its own.
  expect(await (await ask("/games?q=ash", async () => new Response("found"))).text()).toBe("found");
  slow.done();
  await Promise.all(busy);
});

/** Its bytes, to compare them. */
const drawn = async (answer: Response) => Buffer.from(await answer.arrayBuffer());

test("a picture that waited too long, or for which there is no place, gets something to draw that nobody keeps", async () => {
  tally.take();
  const ask = (path: string, make: () => Promise<Response>, signal?: AbortSignal) => inTurn(new Request(`https://goodplay.example${path}`, { headers: { [NETWORK_HEADER]: "203.0.113.9" }, signal: signal ?? null }), make);
  const never = () => new Promise<Response>(() => {});
  for (const _ of Array(300)) void ask("/pictures/cover_big/co1.jpg", never);
  const answer = await ask("/pictures/cover_big/co2.jpg", never);
  expect([answer.status, answer.headers.get("cache-control"), answer.headers.get("content-type"), await drawn(answer)]).toEqual([429, "no-store", "image/png", standInFor("cover_big")]);
  expect(tally.take()).toContain("1 waited too long here");
});

test("app requests have their own places, separate from pages and account lists", async () => {
  const slow = waiting();
  let working = 0;
  const busy = Array.from({ length: 16 }, () => {
    const request = new Request("https://goodplay.example/mcp", { method: "POST", body: "{}" });
    return inTurn(request, async () => {
      working++;
      await slow.make();
      return new Response();
    });
  });
  // All bodies have arrived. Four tools must still be waiting in the app line.
  await new Promise(setImmediate);
  let begun = 0;
  const quick = ["/games", "/account/list"].map((path) => inTurn(new Request("https://goodplay.example" + path), async () => {
    begun++;
    return new Response();
  }));
  const started = [working, begun];
  slow.done();
  await Promise.all([...busy, ...quick]);
  expect(started).toEqual([12, 2]);
});

test("only a complete body takes a place, even when the sender leaves halfway", async () => {
  const started: string[] = [];
  function send(name: string) {
    const sender = new AbortController();
    const cancelled = Promise.withResolvers<void>();
    let finish!: () => void;
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(Buffer.from("one"));
        finish = () => {
          controller.enqueue(Buffer.from("two"));
          controller.close();
        };
      },
      cancel: () => cancelled.resolve(),
    });
    const request = new Request("http://localhost/sign-in", { method: "POST", body, duplex: "half", signal: sender.signal } as RequestInit);
    const answer = inTurn(request, async () => {
      started.push(name);
      return new Response(await withBody(request).text());
    });
    return { sender, finish, answer, cancelled: cancelled.promise };
  }

  const slow = send("slow");
  const gone = send("gone");
  const ordinary = send("ordinary");
  ordinary.finish();
  expect(await (await ordinary.answer).text()).toBe("onetwo");
  expect(started).toEqual(["ordinary"]);
  gone.sender.abort();
  expect((await gone.answer).ok).toBe(false);
  await gone.cancelled;
  slow.finish();
  expect(await (await slow.answer).text()).toBe("onetwo");
  expect(started).toEqual(["ordinary", "slow"]);
});

function upload(network: number, chunk: Uint8Array, finish = false) {
  const sender = new AbortController();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(chunk);
      if (finish) controller.close();
    },
  });
  const headers = { [NETWORK_HEADER]: `198.51.100.${network}`, "content-length": "400000" };
  const request = new Request("http://localhost/taste/ask", { method: "POST", headers, body, duplex: "half", signal: sender.signal } as RequestInit);
  return { sender, answer: inTurn(request, async () => new Response("ok"), 400_000) };
}

test("waiting bodies have their own 24 places per network, returned on departure", async () => {
  const chunk = new Uint8Array(1);
  const pending = Array.from({ length: 24 }, () => upload(1, chunk));
  try {
    const response = await upload(1, chunk, true).answer;
    expect([response.status, response.headers.get("retry-after")]).toEqual([429, "5"]);
    expect((await upload(2, chunk, true).answer).status).toBe(200);
    pending[0]!.sender.abort();
    await pending[0]!.answer;
    for (let i = 0; i < 2; i++) expect((await upload(1, chunk, true).answer).status).toBe(200);
  } finally {
    for (const { sender } of pending) sender.abort();
    await Promise.all(pending.map(({ answer }) => answer));
  }
});

test("waiting bodies share 64 MB of received bytes, regardless of the lengths announced", async () => {
  const chunk = new Uint8Array(399_999);
  const pending = Array.from({ length: 160 }, (_, i) => upload(i, chunk));
  try {
    await new Promise(setImmediate);
    // Only 160 bytes are free. Each failed read must give back its first chunk and its network place.
    for (const [end, status] of [["timeout", 408], ["error", 400], ["oversize", 400], ["full", 503]] as const) {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(160));
        },
        pull(controller) {
          if (end === "error") controller.error(new Error("gone"));
          if (end === "oversize" || end === "full") controller.enqueue(new Uint8Array(1));
        },
      }, { highWaterMark: 0 });
      const request = new Request("http://localhost/taste/ask", { method: "POST", body, duplex: "half" } as RequestInit);
      const result = await receive(request, end === "oversize" ? 160 : 400_000, 20, "one", 1);
      expect(result instanceof Response ? result.status : result).toBe(status);
    }
    expect((await upload(200, new Uint8Array(160), true).answer).status).toBe(200);
    const response = await upload(201, new Uint8Array(161), true).answer;
    expect([response.status, response.headers.get("retry-after")]).toEqual([503, "5"]);
    pending[0]!.sender.abort();
    await pending[0]!.answer;
    expect((await upload(201, chunk, true).answer).status).toBe(200);
  } finally {
    for (const { sender } of pending) sender.abort();
    await Promise.all(pending.map(({ answer }) => answer));
  }
});
