import { expect, test } from "vitest";
import { EVERYTHING, planFor, planForAll, planForLocal, planForPart } from "../verify/plan.ts";

const looksFor = (...changed: string[]) => planFor(changed, "HEAD").looks.map(({ name }) => name).toSorted();

test("a change to a page looks at that page", () => {
  expect(looksFor("app/routes/which-game.tsx")).toEqual(["which-game"]);
  expect(looksFor("app/which-game.css")).toEqual(["which-game"]);
});

test("a change to a part looks at every page that has it", () => {
  expect(looksFor("app/components/filters.tsx")).toEqual(["charts", "feel", "for-you", "games"]);
});

test("a change to an answer looks at the pages that ask for it while they are open", () => {
  expect(looksFor("app/routes/feel-suggest.ts")).toEqual(["feel"]);
});

test("what every page has, and what the browsers look at, brings all of them", () => {
  for (const file of ["app/root.tsx", "app/app.css", "app/routes.ts", "vite.config.ts", "test/browser/support/site.ts", "made-up/catalog.ts"]) expect(looksFor(file), file).toEqual([EVERYTHING]);
});

test("a browser test runs when it changes, and nothing is looked at for a command or a document", () => {
  expect(looksFor("test/browser/journeys/sides.spec.ts")).toEqual(["test/browser/journeys/sides.spec.ts"]);
  expect(looksFor("cli/import.ts", "docs/look.md")).toEqual([]);
});

test.each([
  ["docs/numbers.md", "numbers"], ["core/feel/outside.ts", "numbers"], ["ops/coolify/server.sql", "online"], ["ops/coolify/site.env", "online"], ["Dockerfile", "online"],
  ["cli/steam.ts", "commands"], ["core/audit/searches.tsv", "catalog-quality"], ["core/db/migrations/001_foundation.sql", "rights"],
])("a change to %s runs the test that reads or starts it: %s", (file, name) => {
  expect(planFor([file], "HEAD").tests.map((one) => one.file)).toContain(`test/${name}.test.ts`);
});

test("only an automatic look at every page is left to GitHub", () => {
  const all = ["app/root.tsx"];
  expect(planForLocal(all, "HEAD")).toEqual({ ...planFor(all, "HEAD"), looks: [], deferred: true, build: true });
  for (const file of ["app/routes/which-game.tsx", "docs/look.md"]) {
    expect(planForLocal([file], "HEAD")).toEqual(planFor([file], "HEAD"));
  }
  expect(planForAll().looks[0]?.name).toBe(EVERYTHING);
  expect(planForPart("firefox-1").share?.browser).toBe("firefox");
  expect(planForPart("code").looks).toEqual([]);
});
