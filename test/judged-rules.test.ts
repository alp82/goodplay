import { expect, test } from "vitest";
import { findAmong, type Understood } from "../core/feel/index.ts";
import { queryOf } from "../core/judged/answers.ts";
import { countsOf, type Measured } from "../core/judged/measure.ts";
import { compare } from "../core/judged/sayings.ts";
import { onSurface, report } from "../core/judged/report.ts";
import { visiblePlaces } from "../core/taste/wall.ts";

const reading = (text: string): Understood => {
  const { rest: _, ...among } = findAmong(text);
  return { among, like: [], called: [], more: [], less: [], never: [], left: [] };
};

test("a judged sentence keeps its play restriction", () => {
  expect(queryOf(reading("couch co-op puzzle games for two")).play).toBe("two-on-one-screen");
});

test("a wall needs enough usable loves and shows surprises before uncertain games", () => {
  const places = Array.from({ length: 8 }, (_, row) => ({ row, strand: null, longShot: row === 6 }));
  const level = (row: number) => row === 0 ? "open" : row >= 6 ? "hardly" : "worth";
  expect(visiblePlaces(2, places, level)).toEqual([]);
  expect(visiblePlaces(3, places, level).map(({ row }) => row)).toEqual([1, 2, 3, 4, 5, 6, 0]);
});

test("a common word does not identify a game and extra filters count both ways", () => {
  const said = reading("on Switch");
  said.among.from = 2026;
  said.like = [{ slug: "perfect-dark" } as Understood["like"][number]];
  const saying = { ask: "", part: "open" as const, means: [["=dark-souls"]] };
  expect(compare(saying, said)).toMatchObject({ missed: ["=dark-souls"], unmeant: ["=perfect-dark", "@switch", "from:2026"], understood: 3 });
  expect(compare({ ...saying, means: [["=dark-souls", "=perfect-dark"], ["@switch"], ["from:2025"]] }, said)).toMatchObject({ missed: [], unmeant: [] });
});

test("only zero is a miss and an unknown grade gives no coverage", () => {
  expect(countsOf([0.5, 0, null])).toEqual({ wrong: 1, unjudged: 1 });
});

test("the report distinguishes final selection from neighbour generation", () => {
  expect(report([], null).join(" ")).toContain("final selection");
});

test("an open gain cannot hide a blind loss", () => {
  const scores = (["open", "blind"] as const).map((part) => ({ question: { kind: "mood", part }, first12: part === "open" ? 54 : 46 } as Measured));
  expect(onSurface(scores, "feel", "blind").map(({ first12 }) => first12)).toEqual([46]);
});
