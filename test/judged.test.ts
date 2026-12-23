import { expect, test } from "vitest";
import { loadExtract, measure, onSurface, readJudgements, readQuestions, total } from "../core/judged/index.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
const a = performance.now();
await loadExtract(sql);
console.log("load", performance.now() - a);
const b = performance.now();
const measured = await measure(sql, readQuestions(), readJudgements());
console.log("measure", performance.now() - b);

test("the extract finds games", () => {
  console.log(total(onSurface(measured, "feel")));
  expect(measured.filter(({ shown }) => shown.length > 0).length).toBeGreaterThan(200);
});
