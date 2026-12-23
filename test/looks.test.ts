import { expect, test } from "vitest";
import { EVERYTHING, planFor } from "../verify/plan.ts";

const looksFor = (...changed: string[]) => planFor(changed, "HEAD").looks.map(({ name }) => name).toSorted();

test("a change to a page looks at that page", () => {
  expect(looksFor("app/routes/draw.tsx")).toEqual(["draw"]);
  expect(looksFor("app/draw.css")).toEqual(["draw"]);
});

test("a change to a part looks at every page that has it", () => {
  expect(looksFor("app/components/filters.tsx")).toEqual(["feel", "for-you", "games", "start"]);
});

test("a change to an answer looks at the pages that ask for it while they are open", () => {
  expect(looksFor("app/routes/feel-suggest.ts")).toEqual(["account", "feel", "for-you"]);
});

test("what every page has, and what the browsers look at, brings all of them", () => {
  for (const file of ["app/root.tsx", "app/app.css", "app/routes.ts", "vite.config.ts", "test/browser/support/site.ts", "made-up/catalog.ts"]) expect(looksFor(file), file).toEqual([EVERYTHING]);
});

test("a browser test runs when it changes, and nothing is looked at for a command or a document", () => {
  expect(looksFor("test/browser/journeys/draw.spec.ts")).toEqual(["test/browser/journeys/draw.spec.ts"]);
  expect(looksFor("cli/import.ts", "docs/look.md")).toEqual([]);
});
