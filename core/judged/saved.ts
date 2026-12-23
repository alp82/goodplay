import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Measured } from "./measure.ts";

/** The first five and the first twelve of each question, as they were when somebody saved them. */
export interface Saved {
  /** The day, because more fingerprints mean more games that compete. */
  day: string;
  games: number;
  questions: Record<string, [first5: number | null, first12: number | null]>;
}

const at = (name: string) => new URL(`lists/${name}.json`, import.meta.url);

export function readSaved(name: string): Saved | null {
  return existsSync(at(name)) ? (JSON.parse(readFileSync(at(name), "utf8")) as Saved) : null;
}

export function save(name: string, measured: Measured[], games: number): void {
  const round = (value: number | null) => (value === null ? null : Math.round(10 * value) / 10);
  const lines = measured.map(({ question, first5, first12 }) => `    ${JSON.stringify(question.id)}: ${JSON.stringify([round(first5), round(first12)])}`);
  writeFileSync(at(name), `{\n  "day": "${new Date().toISOString().slice(0, 10)}",\n  "games": ${games},\n  "questions": {\n${lines.join(",\n")}\n  }\n}\n`);
}

export interface Change {
  measured: Measured;
  before: number;
  after: number;
}

/** A smaller change of one question is one game that moved up or down a grade. */
const NOTICEABLE = 8;

/** The questions whose first twelve got better or worse, the largest change first. */
export function changesSince({ questions }: Saved, measured: Measured[]): Change[] {
  return measured
    .flatMap((one) => {
      const before = questions[one.question.id]?.[1] ?? null;
      return before === null || one.first12 === null || Math.abs(one.first12 - before) < NOTICEABLE ? [] : [{ measured: one, before, after: one.first12 }];
    })
    .toSorted((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
}
