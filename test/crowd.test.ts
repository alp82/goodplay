import { expect, test } from "vitest";
import { Crowd } from "../app/crowd.server.ts";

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
  await expect(crowd.serve(null, async () => "never")).rejects.toMatchObject(refused(503));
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
  await expect(crowd.serve("198.51.100.1", async () => "never")).rejects.toMatchObject(refused(429));
  expect(await crowd.serve("198.51.100.2", async () => "here")).toBe("here");
  for (const { done } of all) done();
  await Promise.all(busy);
  expect(await crowd.serve("198.51.100.1", async () => "here")).toBe("here");
});

test("nobody waits for ever, and the work that goes on keeps its place", async () => {
  const crowd = new Crowd({ atOnce: 1, longest: 20 });
  const slow = waiting();
  await expect(crowd.serve(null, slow.make)).rejects.toMatchObject(refused(503));
  await expect(crowd.serve(null, async () => "never")).rejects.toMatchObject(refused(503));
  slow.done();
  await new Promise(setImmediate);
  expect(await crowd.serve(null, async () => "here")).toBe("here");
});

test("a failure is handed on and gives its place back", async () => {
  const crowd = new Crowd({ atOnce: 1 });
  await expect(crowd.serve(null, () => Promise.reject(new Error("broken")))).rejects.toThrow("broken");
  expect(await crowd.serve(null, async () => "here")).toBe("here");
});
