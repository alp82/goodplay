import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "../db/client.ts";
import { slugsOf } from "./answers.ts";
import { type Grade, isDisputed, type Judgement, type Question, settled } from "./lists.ts";
import { describe, names } from "./pool.ts";

/** Games that are to be judged as answers to one question. */
export interface Open {
  question: Question;
  games: number[];
}

/** So many games fit on one sheet. A judge with more of them gets careless. */
const PER_SHEET = 480;
/** Two judges get the same games, each in an order of their own. */
const JUDGES = ["a", "b"] as const;
export const THIRD = "c";

const mixedBy = (salt: string) => (id: number) => createHash("md5").update(`${salt} ${id}`).digest("hex");

/**
 * Writes sheets for judges into a folder. Nothing on them says where a game
 * came from, how many points it has or what somebody else thinks of it.
 */
export async function writeSheets(sql: Database, folder: string, open: Open[], judges: readonly string[] = JUDGES): Promise<string[]> {
  const known = new Map((await names(sql, [...new Set(open.flatMap(({ games }) => games))])).map(({ id, text }) => [id, text]));
  const sheets: Open[][] = [];
  let left = 0;
  for (const one of open.filter(({ games }) => games.length > 0)) {
    if (left < one.games.length) {
      sheets.push([]);
      left = PER_SHEET;
    }
    sheets.at(-1)!.push(one);
    left -= one.games.length;
  }
  const files: string[] = [];
  for (const [index, sheet] of sheets.entries()) {
    const blocks = new Map(await Promise.all(sheet.map(async (one) => [one, await describe(sql, one.question)] as const)));
    for (const judge of judges) {
      const text = sheet.map((one) => {
        const order = mixedBy(`${judge} ${one.question.id}`);
        const games = one.games.map((id) => ({ id, place: order(id) })).toSorted((a, b) => (a.place < b.place ? -1 : 1));
        return [`# ${one.question.id}`, ...(blocks.get(one) ?? []), "", ...games.map(({ id }) => `${id} | ${known.get(id)}`)].join("\n");
      });
      const file = `sheet-${String(index + 1).padStart(2, "0")}-${judge}.txt`;
      writeFileSync(join(folder, file), `${text.join("\n\n")}\n`);
      files.push(file);
    }
  }
  return files;
}

/** What a judge has to be told. It says nothing about how games are found, and neither may whoever hands it over. */
export const TASK = `You judge how well video games answer what somebody wants. Read the sheet and judge every game on it for the question that it stands under.

3: just what they asked for. You would name it yourself.
2: fits well. They would be glad to see it.
1: fits in part, or somebody would have to explain why it is there.
0: doesn't fit, misses what matters most to them, or has what they don't want.
?: you don't know this game well enough to say. Don't guess from its name.

- Judge the game against the question and nothing else: not whether it is good, new or famous, and not how many good ones the list has. A question can have thirty that fit or none.
- Take the question as a person means it who isn't choosing words carefully. Everything in it counts, and what must not be there counts most.
- For a question that names a game, what counts is what it is like to play and to feel, and not that name, studio or series are the same. The next part of a series can be a 3.
- The games stand in no order. How they were found is not your matter.
- Judge every single game by what you know about it. Write no program that does it.

Write one file beside the sheet, with ".answer" before ".txt". Repeat each heading, and give every game one line with its number, the grade and a reason of two to six words:

# like-003
48213 2 slow and sad, but has fights
7712 ? don't know it`;

/** The same for somebody who names games before anybody has seen a list. */
export const NAMING_TASK = `You know video games of all kinds and times. For every question on the sheet, name the 8 games that you would tell this person about, the best first. Only out of your own head: look nothing up. Take the question as a person means it who isn't choosing words carefully. Not only the famous ones: for each question at least three that many people wouldn't think of. When fewer games really fit, name fewer. Don't name the games that the question itself names.

Write one file beside the sheet, with ".answer" before ".txt". Repeat each heading, and give every game one line with its English title and the year in which it first came out:

# like-003
The Longest Journey (1999)
Syberia (2002)`;

const PER_NAMING = 70;

/** Writes the questions down for whoever names games out of their own head. */
export async function writeQuestions(sql: Database, folder: string, questions: Question[]): Promise<string[]> {
  const files: string[] = [];
  for (let start = 0; start < questions.length; start += PER_NAMING) {
    const blocks = await Promise.all(questions.slice(start, start + PER_NAMING).map(async (question) => [`# ${question.id}`, ...(await describe(sql, question))].join("\n")));
    const file = `names-${files.length + 1}.txt`;
    writeFileSync(join(folder, file), `${blocks.join("\n\n")}\n`);
    files.push(file);
  }
  return files;
}

/** What was named for each question. */
export function readNamed(folder: string): Map<string, string[]> {
  const files = readdirSync(folder).filter((name) => /^names-\d+\.answer\.txt$/.test(name));
  const all = files.flatMap((file) => entries(readFileSync(join(folder, file), "utf8"), /^(.+ \(\d{4}\))\s*$/));
  return new Map([...Map.groupBy(all, ({ question }) => question)].map(([question, own]) => [question, own.map(({ match }) => match[1]!)]));
}

interface Answered {
  question: string;
  id: number;
  judge: string;
  grade: Grade;
  reason: string;
}

const LINE = /^(\d+)\s+([0-3?])\s*(.*)$/;

/** Reads what the judges wrote, and names every game that was forgotten or never asked about. */
export function readAnswers(folder: string): { answers: Answered[]; problems: string[] } {
  const answers: Answered[] = [];
  const problems: string[] = [];
  const files = readdirSync(folder);
  for (const file of files.filter((name) => /^sheet-\d+-\w+\.txt$/.test(name)).toSorted()) {
    const written = file.replace(".txt", ".answer.txt");
    if (!files.includes(written)) {
      problems.push(`${file} has no answer yet`);
      continue;
    }
    const judge = /-(\w+)\.txt$/.exec(file)?.[1] ?? "";
    const open = new Set(entries(readFileSync(join(folder, file), "utf8"), /^(\d+) \|/).map(({ question, match }) => `${question} ${match[1]}`));
    for (const { question, match } of entries(readFileSync(join(folder, written), "utf8"), LINE)) {
      const [, id, grade, reason] = match as unknown as [string, string, string, string];
      if (!open.delete(`${question} ${id}`)) problems.push(`${written}: nobody asked about ${id} for ${question}, or it stands there twice`);
      else answers.push({ question, id: Number(id), judge, grade: grade === "?" ? null : (Number(grade) as Grade), reason: reason.replace(/\s+/g, " ").trim() });
    }
    if (open.size > 0) problems.push(`${written}: ${open.size} games have no grade, such as ${[...open].slice(0, 3).join(", ")}`);
  }
  return { answers, problems };
}

function entries(text: string, line: RegExp): { question: string; match: RegExpExecArray }[] {
  let question = "";
  return text.split("\n").flatMap((one) => {
    const heading = /^#+\s*(\S+)/.exec(one);
    if (heading) question = heading[1]!;
    const match = heading ? null : line.exec(one.trim());
    return match ? [{ question, match }] : [];
  });
}

/** Adds answers to what was judged before. The third judge's grade goes behind the first two. */
export async function takeAnswers(sql: Database, before: Judgement[], answers: Answered[]): Promise<Judgement[]> {
  const slugs = await slugsOf(sql, [...new Set(answers.map(({ id }) => id))]);
  const all = new Map(before.map((one) => [`${one.question} ${one.slug}`, { ...one, reasons: one.grades.map(() => one.reason) }]));
  for (const { question, id, grade, reason } of answers.toSorted((a, b) => (a.judge < b.judge ? -1 : 1))) {
    const slug = slugs.get(id);
    if (slug === undefined) throw new Error(`There is no game ${id} in this database.`);
    const key = `${question} ${slug}`;
    const own = all.get(key) ?? { question, slug, grades: [], reason: "", reasons: [] };
    all.set(key, { ...own, grades: [...own.grades, grade], reasons: [...own.reasons, reason] });
  }
  return [...all.values()].map(({ reasons, ...one }) => ({ ...one, reason: closest(one.grades, reasons) }));
}

function closest(grades: Grade[], reasons: string[]): string {
  const counts = settled(grades);
  if (counts === null) return reasons[0] ?? "";
  const gap = (index: number) => (grades[index] === null ? Infinity : Math.abs(grades[index]! - counts));
  return reasons.reduce((best, reason, index) => (gap(index) < gap(best.index) ? { reason, index } : best), { reason: reasons[0] ?? "", index: 0 }).reason;
}

/** The games where two judges are too far apart, for a third one. */
export async function disputed(sql: Database, questions: Question[], judgements: Judgement[]): Promise<Open[]> {
  const open = judgements.filter(({ grades }) => isDisputed(grades));
  const ids = new Map((await sql<{ id: number; slug: string }[]>`select id, slug from games where slug = any(${[...new Set(open.map(({ slug }) => slug))]}::text[])`).map(({ id, slug }) => [slug, id]));
  return questions.map((question) => ({ question, games: open.filter((one) => one.question === question.id).flatMap(({ slug }) => ids.get(slug) ?? []) }));
}
