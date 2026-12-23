import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestError, TestResult } from "@playwright/test/reporter";

/** What `npm run verify` reads. */
export interface Seen {
  faults: string[];
  count: number;
  slow: string[];
  /** When the first look began, in milliseconds since 1970: before that it waited for its turn. */
  started: number;
}

const FOLDER = "node_modules/.cache/pages";
/** Pictures of a run from before that nobody needs any more. */
const KEPT = 24 * 3600 * 1000;
const MOST_LINES = 14;
/** One test this slow holds up everybody. */
const SLOW = 15_000;

/** Says what somebody would have seen, and where the picture is. Nothing is said about tests that pass. */
export default class SaysWhatIsSeen implements Reporter {
  readonly #seen: Seen = { faults: [], count: 0, slow: [], started: Date.now() };
  #started = 0;

  onBegin(_config: FullConfig, suite: Suite): void {
    this.#started = performance.now();
    this.#seen.count = suite.allTests().length;
    mkdirSync(FOLDER, { recursive: true });
    for (const name of readdirSync(FOLDER)) if (Date.now() - statSync(join(FOLDER, name)).mtimeMs > KEPT) rmSync(join(FOLDER, name), { recursive: true, force: true });
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const [, browser, , ...title] = test.titlePath();
    const name = `${title.filter(Boolean).join(" ")} (${browser})`;
    if (result.duration > SLOW) this.#seen.slow.push(`${name} took ${Math.round(result.duration / 1000)} s`);
    if (result.status === "passed" || result.status === "skipped") return;
    const pictures = result.attachments.flatMap(({ path, contentType }) => (path && contentType.startsWith("image/") ? [`Picture: ${relative(process.cwd(), path)}`] : []));
    const words = result.status === "interrupted" ? ["It was stopped"] : result.errors.flatMap(linesOf).slice(0, MOST_LINES);
    this.#say([name, ...words, ...pictures, `Again: npx playwright test ${relative(process.cwd(), test.location.file)}:${test.location.line} --project=${browser}`]);
  }

  onError(error: TestError): void {
    this.#say(linesOf(error).slice(0, MOST_LINES));
  }

  onEnd({ status }: FullResult): void {
    const { GOODPLAY_REPORT: report } = process.env;
    if (report) {
      mkdirSync(dirname(report), { recursive: true });
      writeFileSync(report, JSON.stringify(this.#seen));
    }
    const { count, faults } = this.#seen;
    console.log(`${count} looks in ${((performance.now() - this.#started) / 1000).toFixed(1)} s: ${status === "passed" ? "all fine" : faults.length > 0 ? `${faults.length} not fine` : status}`);
  }

  #say(lines: string[]): void {
    const fault = lines.join("\n    ");
    this.#seen.faults.push(fault);
    console.log(`${fault}\n`);
  }
}

const linesOf = ({ message = "", stack = "" }: TestError): string[] => {
  const lines = stripVTControlCharacters(message || stack).replaceAll(`${process.cwd()}/`, "").split("\n").map((line) => line.trimEnd()).filter(Boolean);
  // How often it was tried says nothing that the lines before don't.
  const log = lines.findIndex((line) => line.startsWith("Call log:"));
  return log < 0 ? lines : lines.slice(0, log);
};
