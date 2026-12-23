import { readFileSync, writeFileSync } from "node:fs";

/** What a question is about. The first ones are sentences for finding by feel. */
export const KINDS = {
  mood: "One mood", several: "Several wishes", like: "Like a game", but: "Like a game, but", nogo: "With a no-go", evening: "An evening", slang: "Slang and slips", corner: "A small corner", scarce: "Hardly any answer",
  famous: "Known to everybody", known: "Known to many", odd: "Odd ones", player: "For somebody",
} as const;
export type Kind = keyof typeof KINDS;
/** What recommends the games: finding by feel, the similar games on a page, or somebody's own taste. */
export const SURFACES = { feel: "Finding by feel", similar: "Similar games", taste: "Games for somebody" } as const;
export type Surface = keyof typeof SURFACES;

export const surfaceOf = (kind: Kind): Surface => (kind === "player" ? "taste" : kind === "famous" || kind === "known" || kind === "odd" ? "similar" : "feel");

export interface Question {
  id: string;
  kind: Kind;
  /** Whoever mends something looks at the open ones. The blind ones only count at the end, and nobody reads them. */
  part: "open" | "blind";
  /** A sentence, the slug of a game, or the key of an invented player. */
  ask: string;
}

/** From 0, doesn't fit, to 3, just what was asked for. Null when a judge doesn't know the game. */
export type Grade = 0 | 1 | 2 | 3 | null;

/** What the judges say about one game as an answer to one question. */
export interface Judgement {
  question: string;
  slug: string;
  /** Two of them, and a third where they were far apart. */
  grades: Grade[];
  /** In a few words, by the judge who is closest to what counts. */
  reason: string;
}

/** So far apart, two judges need a third. */
export const FAR_APART = 2;

const at = (name: string) => new URL(`lists/${name}`, import.meta.url);
const readRows = (name: string): string[][] => readFileSync(at(name), "utf8").split("\n").filter(Boolean).map((line) => line.split("\t"));
const writeRows = (name: string, rows: string[][]) => writeFileSync(at(name), rows.map((row) => `${row.join("\t")}\n`).join(""));

export const readQuestions = (): Question[] => readRows("questions.tsv").map(([id, kind, part, ask]) => ({ id: id!, kind: kind as Kind, part: part as Question["part"], ask: ask! }));

export const readJudgements = (): Judgement[] =>
  readRows("judgements.tsv").map(([question, slug, grades, reason]) => ({ question: question!, slug: slug!, grades: [...grades!].map((one) => (one === "?" ? null : (Number(one) as Grade))), reason: reason ?? "" }));

export function writeJudgements(judgements: Judgement[]): void {
  const sorted = judgements.toSorted((a, b) => (a.question === b.question ? 0 : a.question < b.question ? -1 : 1) || (a.slug < b.slug ? -1 : 1));
  writeRows("judgements.tsv", sorted.map(({ question, slug, grades, reason }) => [question, slug, grades.map((grade) => grade ?? "?").join(""), reason]));
}

/** What counts: the middle of what the judges said, or null when none of them knows the game. */
export function settled(grades: Grade[]): number | null {
  const known = grades.filter((grade) => grade !== null).toSorted((a, b) => a - b);
  if (known.length === 0) return null;
  const half = known.length >> 1;
  return known.length % 2 === 1 ? known[half]! : (known[half - 1]! + known[half]!) / 2;
}

export const isDisputed = ([one, other, ...more]: Grade[]): boolean => more.length === 0 && one !== null && other !== null && one !== undefined && other !== undefined && Math.abs(one - other) >= FAR_APART;

/** Every judgement by question, and there by the game's slug. */
export function byQuestion(judgements: Judgement[]): Map<string, Map<string, Judgement>> {
  const all = new Map<string, Map<string, Judgement>>();
  for (const one of judgements) {
    let own = all.get(one.question);
    if (!own) all.set(one.question, (own = new Map()));
    own.set(one.slug, one);
  }
  return all;
}

export interface Agreement {
  /** Games that two judges knew. */
  both: number;
  same: number;
  /** The same or one step apart. */
  close: number;
  /** How far beyond chance they agree, where a larger gap counts more: weighted kappa. 0 is chance and 1 is perfect. */
  beyondChance: number;
}

/** How well the first two judges agree, before a third one is asked. */
export function agreement(judgements: Judgement[]): Agreement {
  const pairs = judgements.flatMap(({ grades: [one, other] }) => (typeof one === "number" && typeof other === "number" ? [[one, other] as const] : []));
  if (pairs.length === 0) return { both: 0, same: 0, close: 0, beyondChance: 0 };
  const share = (is: (gap: number) => boolean) => pairs.filter(([one, other]) => is(Math.abs(one - other))).length / pairs.length;
  const count = (side: 0 | 1, grade: number) => pairs.filter((pair) => pair[side] === grade).length / pairs.length;
  const grades = [0, 1, 2, 3];
  const byChance = grades.flatMap((one) => grades.map((other) => count(0, one) * count(1, other) * (one - other) ** 2)).reduce((sum, part) => sum + part, 0);
  const seen = pairs.reduce((sum, [one, other]) => sum + (one - other) ** 2, 0) / pairs.length;
  return { both: pairs.length, same: share((gap) => gap === 0), close: share((gap) => gap <= 1), beyondChance: byChance === 0 ? 1 : 1 - seen / byChance };
}
