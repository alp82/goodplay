import { exists, git, read } from "../files.ts";
import { lostDoors } from "../doors.ts";
import type { Rule } from "../guard.ts";
import { type Baseline, BASELINE, beyond } from "../lint.ts";
import { BUDGET, type Budget } from "../weight.ts";
import { FROM_BEFORE } from "./texts.ts";

/** A file as it was at the commit that this branch comes from. Null when it is new. */
function before<T>(base: string, file: string): T | null {
  const text = git("show", `${base}:${file}`);
  return text === null ? null : (JSON.parse(text) as T);
}
const now = <T>(file: string): T => JSON.parse(read(file)) as T;

/** A commit may raise one when it says why, in a line "Limit-Raised: …". That is for merges of older branches, and for a page that is worth its weight. */
const saidWhy = (base: string) => /^Limit-Raised: \S/m.test(git("log", "--format=%B", `${base}..HEAD`) ?? "");

/** A file that moved is counted under its old name, or the move alone would raise it. */
function oldNames(base: string): Map<string, string> {
  const moves = (git("diff", "--name-status", "--diff-filter=R", "-M", base) ?? "").split("\n").map((line) => line.split("\t"));
  return new Map(moves.flatMap(([, from, to]) => (from && to ? [[to, from] as const] : [])));
}

export const ratchet: Rule[] = [
  {
    says: "What is excused only gets less",
    mend: "Put the list back (`git checkout main -- <file>`) and mend what it was to excuse. Where it has to grow, a commit says why in a line of its own: “Limit-Raised: <why>” (docs/verify.md, “Limits that only get better”).",
    find: ({ base }) => {
      if (saidWhy(base)) return [];
      const lint = before<Baseline>(base, BASELINE);
      const names = oldNames(base);
      const counts = Object.fromEntries(Object.entries(now<Baseline>(BASELINE)).map(([file, rules]) => [names.get(file) ?? file, rules]));
      const raised = lint ? beyond(counts, lint).map(({ file, rule, says }) => `${BASELINE}: ${file}, ${rule}: ${says}`) : [];
      const older = before<string[]>(base, FROM_BEFORE);
      const added = older ? now<string[]>(FROM_BEFORE).filter((text) => !older.includes(text)).map((text) => `${FROM_BEFORE} is new: ${text}`) : [];
      const weights = before<Budget>(base, BUDGET);
      const heavier = weights
        ? (Object.keys(weights) as (keyof Budget)[]).flatMap((kind) => Object.entries(now<Budget>(BUDGET)[kind]).filter(([name, most]) => most > (weights[kind][name] ?? Infinity)).map(([name, most]) => `${BUDGET}: ${kind} of ${name} went from ${weights[kind][name]} to ${most}`))
        : [];
      return [...raised, ...added, ...heavier];
    },
  },
  {
    says: "The lists of the checks name files that exist",
    mend: "Take the file out of the list, or write its new name: `npm run lint -- --update-baseline` does it for the baseline, and the doors are in verify/doors.ts.",
    find: () => [
      ...lostDoors().map((file) => `verify/doors.ts names ${file}`),
      ...Object.keys(now<Baseline>(BASELINE)).filter((file) => !exists(file)).map((file) => `${BASELINE} names ${file}`),
    ],
  },
];
