import { describe, expect, test } from "vitest";
import { agreement, type Judgement, loadExtract, measure, onSurface, readJudgements, readQuestions, readSaved, settled, SURFACES, type Surface, total } from "../core/judged/index.ts";
import { testDatabase } from "./support/database.ts";

/** So far may a kind of recommendation fall below the saved numbers, in points. */
const MOST_LOST = 1;
/** With more games that no judge has seen, the numbers say nothing. */
const MOST_UNJUDGED = 10;
const HELP = "`npm run judged` says which questions got worse, and docs/judged.md what to do about it.";

const questions = readQuestions();
const judgements = readJudgements();
const limit = readSaved("limit")!;

describe("the recommendations", async () => {
  const sql = await testDatabase();
  await loadExtract(sql);
  const measured = await measure(sql, questions, judgements);

  test.each(Object.keys(SURFACES) as Surface[])("of %s are as good as they were", (surface) => {
    const own = onSurface(measured, surface);
    const { first5, first12, unjudged } = total(own);
    const before = [0, 1].map((side) => own.flatMap(({ question }) => limit.questions[question.id]?.[side as 0 | 1] ?? []));
    const [then5, then12] = before.map((values) => values.reduce((sum, value) => sum + value, 0) / values.length);
    expect(unjudged, `Have the new results judged first. ${HELP}`).toBeLessThanOrEqual(MOST_UNJUDGED);
    expect(first5, `The first 5 were better. ${HELP}`).toBeGreaterThanOrEqual(then5! - MOST_LOST);
    expect(first12, `The first 12 were better. ${HELP}`).toBeGreaterThanOrEqual(then12! - MOST_LOST);
  });

  test("answer every question that they answered before", () => {
    const silent = measured.filter(({ question, first12 }) => first12 === null && limit.questions[question.id]?.[1] != null);
    expect(silent.map(({ question }) => question.id), HELP).toEqual([]);
  });
});

describe("the lists", () => {
  test("have a judgement for every question, and no question twice", () => {
    const judged = new Set(judgements.map(({ question }) => question));
    expect(questions.filter(({ id }) => !judged.has(id)).map(({ id }) => id)).toEqual([]);
    expect(new Set(questions.map(({ id }) => id)).size).toBe(questions.length);
  });
});

describe("a grade", () => {
  test("is the middle of what the judges said, and a judge who doesn't know the game says nothing", () => {
    expect([settled([2, 3]), settled([0, 3, 1]), settled([null, 2]), settled([null, null])]).toEqual([2.5, 1, 2, null]);
  });

  test("agrees beyond chance only when judges tell games apart in the same way", () => {
    const pairs = (...grades: Judgement["grades"][]) => agreement(grades.map((own) => ({ question: "", slug: "", grades: own, reason: "" })));
    expect(pairs([0, 0], [1, 1], [2, 2], [3, 3]).beyondChance).toBe(1);
    expect(pairs([0, 0], [0, 3], [3, 0], [3, 3])).toEqual({ both: 4, same: 0.5, close: 0.5, beyondChance: 0 });
    expect(pairs([null, 3], [1, 2])).toMatchObject({ both: 1, same: 0, close: 1 });
  });
});
