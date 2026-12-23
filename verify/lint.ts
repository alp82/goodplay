import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { allFiles, exists, git, read, ROOT } from "./files.ts";
import { findWindows } from "./doors.ts";
import { forgetGone } from "./guards/texts.ts";
import { bin, run } from "./run.ts";

/**
 * Oxlint and the doors of core/, held against a baseline: how often each file
 * broke a rule before the rule came. A count may fall and never rises, and a
 * file that isn't in it breaks no rule at all.
 */
export interface Finding {
  file: string;
  line: number;
  rule: string;
  message: string;
}

/** By file and rule. "eslint(max-lines) worst" is how far the worst place goes, for rules about size. */
export type Baseline = Record<string, Record<string, number>>;

export const BASELINE = "verify/lint-baseline.json";
const CODE = /\.(ts|tsx|mjs|js)$/;
const WORST = " worst";
/** Something that was too large already may grow by a twentieth, so that a fix in it isn't blocked. */
const ROOM = 1.05;
/**
 * An entry of a list that is known to be long enough, and an element that is
 * there whenever its page runs. Both are everywhere in good code here, because
 * the types can't know it.
 */
const KNOWN_TO_BE_THERE = /(\]|\.(at|pop|shift)\([^()]*\)|\.current)!$/;

export async function findAll(files: string[]): Promise<Finding[]> {
  if (files.length === 0) return [];
  const { out, code } = await run(bin("oxlint"), ["--format", "json", "--no-error-on-unmatched-pattern", "--threads", "4", ...files]);
  const start = out.indexOf("{");
  if (start < 0) {
    if (code === 0) return findWindows(files);
    throw new Error(`oxlint gave no report:\n${out.slice(0, 2000)}`);
  }
  const { diagnostics } = JSON.parse(out.slice(start)) as { diagnostics: { filename?: string; code?: string; message: string; labels: { span: { offset: number; length: number; line: number } }[] }[] };
  const sources = new Map<string, Buffer>();
  const isKnown = (file: string | undefined, span: { offset: number; length: number } | undefined) => {
    if (!file || !span) return false;
    if (!sources.has(file)) sources.set(file, readFileSync(join(ROOT, file)));
    return KNOWN_TO_BE_THERE.test(sources.get(file)!.subarray(span.offset, span.offset + span.length).toString());
  };
  const found = diagnostics
    .filter((one) => one.code !== "typescript(no-non-null-assertion)" || !isKnown(one.filename, one.labels[0]?.span))
    .map((one): Finding => ({ file: one.filename ?? "oxlint", line: one.labels[0]?.span.line ?? 1, rule: one.code ?? "syntax", message: one.message }));
  return [...found, ...findWindows(files)];
}

/** What a message says about size, as in "has a complexity of 18" or "too many lines (92)". */
const sizeIn = (message: string): number => Number(/complexity of (\d+)|\((\d+)\)/.exec(message)?.slice(1).find(Boolean) ?? 0);

export function count(findings: Finding[]): Baseline {
  const counts: Baseline = {};
  for (const { file, rule, message } of findings) {
    const own = (counts[file] ??= {});
    own[rule] = (own[rule] ?? 0) + 1;
    const size = sizeIn(message);
    if (size > 0) own[rule + WORST] = Math.max(own[rule + WORST] ?? 0, size);
  }
  return counts;
}

/** Where a file breaks a rule more often, or further, than it may. */
export function beyond(now: Baseline, before: Baseline): { file: string; rule: string; says: string }[] {
  return Object.entries(now).flatMap(([file, rules]) =>
    Object.entries(rules).flatMap(([name, value]) => {
      const was = before[file]?.[name] ?? 0;
      if (!name.endsWith(WORST)) return value > was ? [{ file, rule: name, says: was === 0 ? "none allowed" : `${value} times, ${was} before` }] : [];
      // A new place that is too large is counted above.
      return was > 0 && value > Math.ceil(was * ROOM) ? [{ file, rule: name.slice(0, -WORST.length), says: `grew from ${was} to ${value}` }] : [];
    }),
  );
}

export const readBaseline = (): Baseline => (exists(BASELINE) ? (JSON.parse(read(BASELINE)) as Baseline) : {});
/** One file on a line, so that two branches that clean up different files don't meet. */
export function writeBaseline(baseline: Baseline): void {
  const lines = Object.entries(baseline).toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([file, rules]) => `${JSON.stringify(file)}: ${JSON.stringify(Object.fromEntries(Object.entries(rules).toSorted(([a], [b]) => (a < b ? -1 : 1))))}`);
  writeFileSync(join(ROOT, BASELINE), `{\n${lines.join(",\n")}\n}\n`);
}

/** The faults of these files in plain lines: the rule, and every place in the file where it is broken. */
export async function lint(files: string[]): Promise<string[]> {
  const findings = await findAll(files.filter((file) => CODE.test(file) && exists(file)));
  return beyond(count(findings), readBaseline()).flatMap(({ file, rule, says }) => [
    `${file}: ${rule} ${says}`,
    ...findings.filter((one) => one.file === file && one.rule === rule).slice(0, 8).map(({ line, message }) => `    ${file}:${line}  ${message}`),
  ]);
}

const sum = (baseline: Baseline) => Object.values(baseline).flatMap((rules) => Object.entries(rules)).reduce((all, [name, value]) => all + (name.endsWith(WORST) ? 0 : value), 0);

/** Files that moved on this branch take their counts along. */
function withMoves(baseline: Baseline): Baseline {
  const moved = { ...baseline };
  const base = git("merge-base", "main", "HEAD") ?? "HEAD";
  for (const line of (git("diff", "--name-status", "--diff-filter=R", "-M", base) ?? "").split("\n")) {
    const [, from, to] = line.split("\t");
    if (!from || !to || !moved[from] || moved[to]) continue;
    moved[to] = moved[from];
    delete moved[from];
  }
  return moved;
}

/** The lower of both everywhere. What is new is left out, so writing it can't excuse anything. */
function lowered(before: Baseline, now: Baseline): Baseline {
  return Object.fromEntries(
    Object.entries(before).map(([file, rules]) => [file, Object.fromEntries(Object.entries(rules).map(([name, value]) => [name, Math.min(value, now[file]?.[name] ?? 0)] as const).filter(([, value]) => value > 0))] as const)
      .filter(([, rules]) => Object.keys(rules).length > 0),
  );
}

/** `npm run lint`, for the files that are named or for all. */
async function main(args: string[]): Promise<number> {
  const named = args.filter((argument) => !argument.startsWith("--"));
  const files = named.length > 0 ? named : allFiles();
  if (args.includes("--update-baseline") || args.includes("--accept-new")) {
    const [before, now] = [withMoves(readBaseline()), count(await findAll(allFiles().filter((file) => CODE.test(file))))];
    const next = args.includes("--accept-new") ? now : lowered(before, now);
    writeBaseline(next);
    forgetGone();
    console.log(`${BASELINE}: ${sum(before)} before, ${sum(next)} now`);
  }
  const faults = await lint(files);
  for (const fault of faults) console.log(fault);
  console.log(faults.length > 0 ? "lint: FAILED. How to mend each rule: docs/verify.md" : "lint: ok");
  return faults.length > 0 ? 1 : 0;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
