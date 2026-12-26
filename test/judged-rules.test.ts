import { expect, test } from "vitest";
import { findAmong, type Understood } from "../core/feel/index.ts";
import { queryOf } from "../core/judged/answers.ts";

const reading = (text: string): Understood => {
  const { rest: _, ...among } = findAmong(text);
  return { among, like: [], called: [], more: [], less: [], never: [], left: [] };
};

test("a judged sentence keeps its play restriction", () => {
  expect(queryOf(reading("couch co-op puzzle games for two")).play).toBe("two-on-one-screen");
});
