import { appendFileSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestError, TestResult } from "@playwright/test/reporter";
import { againOf } from "./again.ts";

/** What `npm run verify` reads. */
export interface Seen {
  faults: string[];
  count: number;
  slow: string[];
  /** Why some were left out here, or null. */
  leftOut: string | null;
  /** When the first look began, in milliseconds since 1970: before that it waited for its turn. */
  started: number;
  status?: FullResult["status"];
  looks: Record<string, { name: string; state: string }>;
}

const FOLDER = "node_modules/.cache/pages";
/** Pictures of a run from before that nobody needs any more. */
const KEPT = 24 * 3600 * 1000;
const MOST_LINES = 14;
/** One test this slow holds up everybody. */
const SLOW = 15_000;

/** Says what somebody would have seen, and where the picture is. Nothing is said about tests that pass. */
export default class SaysWhatIsSeen implements Reporter {
  readonly #seen: Seen = { faults: [], count: 0, slow: [], leftOut: null, started: Date.now(), looks: {} };
  #started = 0;
  #skipped = 0;
  readonly #told = new Set<string>();

  onBegin(_config: FullConfig, suite: Suite): void {
    this.#started = performance.now();
    this.#seen.count = suite.allTests().length;
    for (const test of suite.allTests()) this.#seen.looks[test.id] = { name: test.titlePath().filter(Boolean).join(" "), state: "never ran" };
    this.#save();
    mkdirSync(FOLDER, { recursive: true });
    for (const name of readdirSync(FOLDER)) if (Date.now() - statSync(join(FOLDER, name)).mtimeMs > KEPT) rmSync(join(FOLDER, name), { recursive: true, force: true });
  }

  onTestBegin(test: TestCase): void {
    this.#mark(test, "running");
  }

  // Append changes between snapshots, so 1,267 looks need only one line each time they start or finish.
  #mark(test: TestCase, state: string): void {
    const report = process.env.GOODPLAY_REPORT;
    if (report) appendFileSync(report + ".steps", `${test.id} ${state}\n`);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const skipped = result.status === "skipped" && result.workerIndex === -1;
    this.#mark(test, skipped ? "never ran" : result.status);
    const [, browser, , ...titles] = test.titlePath();
    const title = titles.filter(Boolean).join(" ");
    const name = `${title} (${browser})`;
    if (result.duration > SLOW) this.#seen.slow.push(`${name} took ${Math.round(result.duration / 1000)} s`);
    // Without a reason it never began, because too much had failed already.
    const why = result.status === "skipped" && result.annotations.find(({ type }) => type === "skip")?.description;
    if (why) {
      this.#skipped += 1;
      this.#seen.leftOut = `${this.#skipped} journeys were left out here. ${why}`;
    }
    if (["passed", "skipped", "interrupted"].includes(result.status)) return;
    // It gets another try, or what is wrong with it was said after the first one.
    const isTriedAgain = result.retry < test.retries && result.annotations.some(({ type }) => type === "network-changed");
    if (isTriedAgain || this.#told.has(test.id)) return;
    this.#told.add(test.id);
    const pictures = result.attachments.flatMap(({ path, contentType }) => (path && contentType.startsWith("image/") ? [`Picture: ${relative(process.cwd(), path)}`] : []));
    const words = result.errors.flatMap(linesOf);
    // The line of a test would be the one of the loop or the helper that made it.
    this.#say([name, ...words, ...pictures, `Again: ${againOf(test.titlePath())}`]);
  }

  onError(error: TestError): void {
    this.#say(linesOf(error));
  }

  // A hard stop can arrive during a write. Keep the last complete report until the next is ready.
  #save(): void {
    const { GOODPLAY_REPORT: report } = process.env;
    if (report) {
      mkdirSync(dirname(report), { recursive: true });
      writeFileSync(report + ".tmp", JSON.stringify(this.#seen));
      renameSync(report + ".tmp", report);
    }
  }

  onEnd({ status }: FullResult): void {
    this.#seen.status = status;
    this.#save();
    const { count, faults, leftOut } = this.#seen;
    if (leftOut) console.log(leftOut);
    console.log(`${count} looks in ${((performance.now() - this.#started) / 1000).toFixed(1)} s: ${status === "passed" ? "all fine" : faults.length > 0 ? `${faults.length} not fine` : status}`);
  }

  #say(lines: string[]): void {
    const fault = lines.join("\n    ");
    this.#seen.faults.push(fault);
    this.#save();
    console.log(`${fault}\n`);
  }
}

const linesOf = ({ message = "", stack = "", location }: TestError): string[] => {
  const lines = stripVTControlCharacters(message || stack).replaceAll(`${process.cwd()}/`, "").split("\n").map((line) => line.trimEnd()).filter(Boolean);
  // How often it was tried says nothing that the lines before don't.
  const log = lines.findIndex((line) => line.startsWith("Call log:"));
  const at = location ? [`At: ${relative(process.cwd(), location.file)}:${location.line}`] : [];
  return [...(log < 0 ? lines : lines.slice(0, log)).slice(0, MOST_LINES), ...at];
};
