import { beforeEach, expect, test, vi } from "vitest";
import { readCatalogQuery } from "../core/catalog/query.ts";

// No game is read here.
vi.mock("../app/database.server.ts", () => ({ sql: null }));
vi.mock("../app/word-planet.server.ts", () => ({ gamesWith: () => null }));
// Whoever compares all games, without doing it. It has to be there before the site looks for it.
const asked: { what: string; with: { mix: { among: object } } }[] = [];
(globalThis as { goodplayCrew?: unknown }).goodplayCrew = { ask: async (question: (typeof asked)[number]) => (asked.push(question), [3, 1, 2]), isFullFor: () => false, hasRead: true };
const { allThatFit, gamesThatFeel, hasMoreThatFeel } = await import("../app/wished.server.ts");
const { readMix } = await import("../app/feel/query.ts");

const read = (query: string) => readCatalogQuery(new URLSearchParams(query));
const somebody = () => ({ from: "here", signal: new AbortController().signal });
beforeEach(() => void asked.splice(0));

test("the workers are asked once for the games of a sentence, however often a page and its planet need them", async () => {
  const [visitor, query] = [somebody(), read("more=feel.tension&platform=switch")];
  expect(await gamesThatFeel(query, visitor)).toEqual([3, 1, 2]);
  expect(await hasMoreThatFeel(query, visitor)).toBe(false);
  expect(await allThatFit(readMix(new URLSearchParams("more=feel.tension&platform=switch")), visitor)).toEqual([3, 1, 2]);
  expect(asked).toHaveLength(1);
  await gamesThatFeel(query, somebody());
  expect(asked, "The planet asks in a request of its own").toHaveLength(1);
});

test("whoever leaves before there is an answer ends nothing for the others", async () => {
  const [query, leaves] = [read("more=feel.calm&platform=switch"), new AbortController()];
  const crew = (globalThis as unknown as { goodplayCrew: { ask: (question: unknown) => Promise<number[]> } }).goodplayCrew;
  const { ask } = crew;
  crew.ask = () => new Promise((_, fail) => leaves.signal.addEventListener("abort", () => fail(new Error("They have left"))));
  const first = gamesThatFeel(query, { from: "here", signal: leaves.signal });
  const second = gamesThatFeel(query, somebody());
  await new Promise((done) => setTimeout(done));
  crew.ask = ask;
  leaves.abort();
  await expect(first).rejects.toThrow("They have left");
  expect(await second).toEqual([3, 1, 2]);
});

test("only the best are named, so whoever compares knows the platform and the years", async () => {
  await gamesThatFeel(read("more=feel.tension&platform=switch&from=2015&play=many-online"), somebody());
  expect(asked[0]!.with.mix.among).toEqual({ platform: "switch", from: 2015, to: null, play: "many-online", age: null });
});

test("the comparison only ranks upcoming releases when asked", async () => {
  await gamesThatFeel(read("more=feel.calm&upcoming=1"), somebody());
  expect(asked[0]!.with.mix.among).toMatchObject({ upcoming: true });
});
