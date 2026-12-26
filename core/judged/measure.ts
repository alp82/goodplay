import type { Database } from "../db/client.ts";
import { answer, findable, LOOKED_AT, slugsOf } from "./answers.ts";
import { byQuestion, type Judgement, type Kind, type Question, settled } from "./lists.ts";

/** How good the answer to one question is. */
export interface Measured {
  question: Question;
  /**
   * From 0 to 100: the grades of the first five and the first twelve games,
   * beside those of the best that the judges know of. A place that stayed
   * empty counts as a 0. Null when too few of them were judged.
   */
  first5: number | null;
  first12: number | null;
  /** Of the first twelve, how many don't fit at all. */
  wrong: number;
  /** How many of the first twelve no judge has seen. They count neither as good nor as bad. */
  unjudged: number;
  shown: { slug: string; grade: number | null; isJudged: boolean; reason: string }[];
  /** Good games that can be found and aren't among the first twelve, the best first. */
  missed: { slug: string; grade: number; reason: string }[];
  left: string[];
}

/** The best that a question allows for has to be at least this good on average, or it says nothing. */
const LEAST_POSSIBLE = 0.25;
/** So much of what is shown has to be judged. */
const LEAST_JUDGED = 0.5;
const GOOD = 2;

export async function measure(sql: Database, questions: Question[], judgements: Judgement[]): Promise<Measured[]> {
  const judged = byQuestion(judgements);
  const known = await findable(sql);
  const measured: Measured[] = [];
  // One after the other, so that a single connection is enough.
  for (const question of questions) {
    const { games, left } = await answer(sql, question);
    const first = games.slice(0, LOOKED_AT);
    const slugs = await slugsOf(sql, first);
    const own = judged.get(question.id) ?? new Map<string, Judgement>();
    const shown = first.map((id) => {
      const slug = slugs.get(id) ?? "";
      const one = own.get(slug);
      return { slug, grade: one ? settled(one.grades) : null, isJudged: one !== undefined, reason: one?.reason ?? "" };
    });
    const possible = [...own.values()].flatMap(({ slug, grades, reason }) => {
      const grade = settled(grades);
      return grade !== null && (known.has(slug) || shown.some((one) => one.slug === slug)) ? [{ slug, grade, reason }] : [];
    }).toSorted((a, b) => b.grade - a.grade);
    const grades = shown.map(({ grade }) => grade);
    measured.push({
      question, left, shown,
      first5: reached(grades, possible, 5), first12: reached(grades, possible, LOOKED_AT),
      ...countsOf(grades),
      missed: possible.filter(({ slug, grade }) => grade >= GOOD && !shown.some((one) => one.slug === slug)),
    });
  }
  return measured;
}

export function countsOf(grades: (number | null)[]) {
  return { wrong: grades.filter((grade) => grade === 0).length, unjudged: grades.filter((grade) => grade === null).length };
}

function reached(grades: (number | null)[], possible: { grade: number }[], count: number): number | null {
  const first = grades.slice(0, count);
  const judged = first.filter((grade) => grade !== null);
  if (judged.length < LEAST_JUDGED * first.length) return null;
  const empty = count - first.length;
  const best = sum(possible.slice(0, count).map(({ grade }) => grade)) / count;
  if (best < LEAST_POSSIBLE) return null;
  return Math.min(100, (100 * sum(judged)) / (judged.length + empty) / best);
}

export interface Total {
  questions: number;
  first5: number;
  first12: number;
  /** Of a hundred games that were shown and judged, how many don't fit at all. */
  wrong: number;
  /** Of a hundred games that were shown, how many nobody has judged. */
  unjudged: number;
}

export function total(measured: Measured[]): Total {
  const mean = (values: (number | null)[]) => {
    const known = values.filter((value) => value !== null);
    return known.length === 0 ? 0 : sum(known) / known.length;
  };
  const shown = sum(measured.map((one) => one.shown.length));
  const unjudged = sum(measured.map((one) => one.unjudged));
  return {
    questions: measured.length, first5: mean(measured.map((one) => one.first5)), first12: mean(measured.map((one) => one.first12)),
    wrong: (100 * sum(measured.map((one) => one.wrong))) / Math.max(1, shown - unjudged), unjudged: (100 * unjudged) / Math.max(1, shown),
  };
}

export const ofKind = (measured: Measured[], kind: Kind): Measured[] => measured.filter(({ question }) => question.kind === kind);

const sum = (values: number[]): number => values.reduce((all, one) => all + one, 0);
