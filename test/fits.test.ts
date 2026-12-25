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

test("a page asks the workers once for the games of a sentence, however often it needs them", async () => {
  const [visitor, query] = [somebody(), read("more=feel.tension&platform=switch")];
  expect(await gamesThatFeel(query, visitor)).toEqual([3, 1, 2]);
  expect(await hasMoreThatFeel(query, visitor)).toBe(false);
  expect(await allThatFit(readMix(new URLSearchParams("more=feel.tension&platform=switch")), visitor)).toEqual([3, 1, 2]);
  expect(asked).toHaveLength(1);
  await gamesThatFeel(query, somebody());
  expect(asked, "The next page asks anew").toHaveLength(2);
});

test("only the best are named, so whoever compares knows the platform and the years", async () => {
  await gamesThatFeel(read("more=feel.tension&platform=switch&from=2015&play=many-online"), somebody());
  expect(asked[0]!.with.mix.among).toEqual({ platform: "switch", from: 2015, to: null, play: "many-online" });
});
