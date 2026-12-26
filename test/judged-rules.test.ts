import { expect, test } from "vitest";
import { findAmong, type Understood } from "../core/feel/index.ts";
import { queryOf } from "../core/judged/answers.ts";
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
