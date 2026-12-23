import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseAst } from "vite";
import { allFiles, baseOf, changedSince, exists, git, read, ROOT } from "./files.ts";
import { buildsOn } from "./imports.ts";
import { bin, mustQueue, run, runBig } from "./run.ts";
import { childrenOf, lineOf, type Node } from "./syntax.ts";
import { startDatabase } from "./tests.ts";

/**
 * `npm run holes` breaks the changed lines one at a time, in a copy of the
 * project, runs the tests that build on them, and says which broken versions
 * no test noticed. Some of those are fine: not every number is a promise.
 *
 *   npm run holes                          the lines that differ from main
 *   npm run holes -- core/taste/match.ts   every line of a file
 */
interface Break {
  file: string;
  line: number;
  what: string;
  start: number;
  end: number;
  instead: string;
}

/** So many are tried, spread over the change. Each takes a few seconds. */
const MOST = 40;
const COPIES = 3;
/** The nearest tests notice first, and a pool of all would take minutes. */
const NEAREST = 8;
const OPPOSITE: Record<string, string> = { "<": ">=", ">": "<=", "<=": ">", ">=": "<", "===": "!==", "!==": "===" };

const short = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 70);

/** Every way in which one node can be broken. */
function breaksOf(node: Node, source: string): Omit<Break, "file" | "line">[] {
  const { start, end } = node;
  const text = (one: Node) => source.slice(one.start, one.end);
  const [left, right, test] = [node.left as Node, node.right as Node, node.test as Node];
  switch (node.type) {
    case "IfStatement":
      return [{ start: test.start, end: test.end, instead: "false", what: `never "if (${short(text(test))})"` }];
    case "LogicalExpression":
      return node.operator === "??" ? [] : [{ start, end, instead: text(left), what: `without "${String(node.operator)} ${short(text(right))}"` }];
    case "BinaryExpression": {
      const other = OPPOSITE[String(node.operator)];
      return other ? [{ start, end, instead: `(${text(left)} ${other} ${text(right)})`, what: `the opposite of "${short(text(node))}"` }] : [];
    }
    case "Literal":
      return typeof node.value === "number" && node.value > 1 ? [{ start, end, instead: String(node.value * 100), what: `${node.value * 100} instead of ${node.value}` }] : [];
    case "ExpressionStatement":
      return /^(await |[\w.]+\()/.test(text(node)) ? [{ start, end, instead: "", what: `without "${short(text(node))}"` }] : [];
    // One condition of a query.
    case "TemplateElement":
      return [...text(node).matchAll(/ and (?!\$)[^\n()]+(?=\n|$)/g)].map((match) => ({ start: start + match.index, end: start + match.index + match[0].length, instead: "", what: `without "${short(match[0])}"` }));
    default:
      return [];
  }
}

function breaksIn(file: string, lines: Set<number> | null): Break[] {
  const source = read(file);
  const found: Break[] = [];
  const walk = (node: Node) => {
    if (node.type.startsWith("TS") && node.type !== "TSNonNullExpression" && node.type !== "TSAsExpression" && node.type !== "TSSatisfiesExpression") return;
    for (const one of breaksOf(node, source)) {
      const line = lineOf(source, one.start);
      if (!lines || lines.has(line)) found.push({ ...one, file, line });
    }
    childrenOf(node).forEach(walk);
  };
  walk(parseAst(source, { lang: file.endsWith("x") ? "tsx" : "ts" }) as unknown as Node);
  return found;
}

/** The lines of a file that differ. Null for a new file, where all do. */
function changedLines(file: string, base: string): Set<number> | null {
  if (git("cat-file", "-e", `${base}:${file}`) === null) return null;
  const parts = [...(git("diff", "--unified=0", base, "--", file) ?? "").matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)];
  return new Set(parts.flatMap(([, from, count = "1"]) => Array.from({ length: Number(count) }, (_, index) => Number(from) + index)));
}

const isOurs = (file: string) => /^(core|app|cli)\/.*\.tsx?$/.test(file) && exists(file);

function breaksFor(named: string[]): Break[] {
  const base = baseOf(undefined);
  const all = named.length > 0 ? named.flatMap((file) => breaksIn(file, null)) : changedSince(base).filter(isOurs).flatMap((file) => breaksIn(file, changedLines(file, base)));
  if (all.length <= MOST) return all;
  console.log(`holes: ${all.length} ways to break it, and ${MOST} of them are tried. Name a file to look closer.`);
  return Array.from({ length: MOST }, (_, index) => all[Math.floor((index * all.length) / MOST)]!);
}

const testsFor = (file: string) => [...buildsOn([file])].filter(([one]) => one.endsWith(".test.ts")).toSorted(([, a], [, b]) => a.steps - b.steps).slice(0, NEAREST).map(([one]) => one);

/** The project once more, outside of it, so that nobody who works here sees a broken line. */
function copy(): string {
  const folder = mkdtempSync(join(tmpdir(), "goodplay-holes-"));
  for (const file of allFiles()) cpSync(join(ROOT, file), join(folder, file));
  symlinkSync(join(ROOT, "node_modules"), join(folder, "node_modules"));
  return folder;
}

const passes = async (cwd: string, tests: string[]) => (await run(bin("vitest"), ["run", ...tests, "--bail=1", "--maxWorkers=2"], { cwd, limit: 90 })).code === 0;

async function main(args: string[]): Promise<number> {
  const breaks = breaksFor(args);
  const missing = breaks.length > 0 ? await startDatabase() : null;
  if (missing) {
    console.log(missing);
    return 2;
  }
  const folders = Array.from({ length: Math.min(COPIES, breaks.length) }, copy);
  const holes: Break[] = [];
  try {
    const tests = [...new Set(breaks.flatMap(({ file }) => testsFor(file)))];
    if (tests.length > 0 && !(await passes(folders[0]!, tests))) {
      console.log("holes: the tests fail already. `npm run verify` says why.");
      return 1;
    }
    const waiting = breaks.values();
    await Promise.all(folders.map(async (folder) => {
      for (const one of waiting) {
        const source = read(one.file);
        writeFileSync(join(folder, one.file), source.slice(0, one.start) + one.instead + source.slice(one.end));
        const own = testsFor(one.file);
        if (own.length === 0 || (await passes(folder, own))) holes.push(one);
        writeFileSync(join(folder, one.file), source);
      }
    }));
  } finally {
    for (const folder of folders) rmSync(folder, { recursive: true, force: true });
  }
  for (const { file, line, what } of holes.toSorted((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line))) console.log(`  ${file}:${line}  ${what}`);
  console.log(`holes: no test noticed ${holes.length} of ${breaks.length} broken versions`);
  return 0;
}

if (mustQueue) {
  console.log("holes: waits for one of the computer's places for big jobs");
  const { code, out } = await runBig(process.execPath, [import.meta.filename, ...process.argv.slice(2)], { limit: 900 });
  console.log(out.trim());
  process.exitCode = code;
} else process.exitCode = await main(process.argv.slice(2));
