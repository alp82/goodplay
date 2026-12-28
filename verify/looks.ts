import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
// Only the type: with the program behind it, every run of verify would start later.
import type { Seen } from "../test/browser/support/reporter.ts";
import { SCRATCH } from "./files.ts";
import { BROWSERS, type Share } from "./parts.ts";
import { EVERYTHING, type Plan } from "./plan.ts";
import { bin, run, runBig } from "./run.ts";
import type { Tested } from "./tests.ts";
import { FOLDER } from "./weight.ts";

/** Each look ends by itself after a minute and a half. A part that needs nearly half of this on GitHub is cut into more, in parts.ts, so that a slow computer never looks like a page that hangs. */
const LIMIT = 600;
export const FULL_LIMIT = LIMIT * BROWSERS.length;

/** Discover the current count without launching browsers, servers or a database. */
export async function listLooks(): Promise<string | null> {
  const { code, out } = await run(bin("playwright"), ["test", "--list", "--reporter=list"]);
  const total = /^Total: (\d+) tests? in /m.exec(out);
  return code === 0 && total ? total[1]! : null;
}
const MOST_FAULTS = 15;

const failed = (fault: string, seconds = 0): Tested => ({ faults: [fault], count: 0, seconds, waited: 0, slow: [] });
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Opens these pages in browsers and walks through them. test/browser/ says how. */
export async function look({ looks, build: isBuilt, share }: Plan): Promise<Tested> {
  const missing = await missingBrowsers(share ? [share.browser] : BROWSERS);
  if (missing) return failed(missing);
  const report = join(SCRATCH, `looks-${process.pid}-${Date.now()}.json`);
  mkdirSync(SCRATCH, { recursive: true });
  // Playwright holds this against the file, the name and the tags of each test, such as "@game".
  const some = looks.map(({ name }) => (name.includes("/") ? escaped(name.replace(/^test\/browser\//, "")) : `@${escaped(name)}(?![\\w-])`));
  const args = ["test", ...(looks[0]!.name === EVERYTHING ? [] : ["--grep", some.join("|")]), ...(share ? only(share) : [])];
  // Keep the build, databases and workers together. A local run has time for all three engines.
  const limit = !share && looks[0]!.name === EVERYTHING ? FULL_LIMIT : LIMIT;
  const asked = Date.now();
  const result = await runBig(bin("playwright"), args, { limit, env: { GOODPLAY_REPORT: report, ...(isBuilt && { GOODPLAY_BUILT: FOLDER }) } });
  const { out, seconds, code } = result;
  const late = result.late || code === 124;
  const why = late ? `No end after ${limit} s` : `Playwright stopped (exit ${code})`;
  if (!existsSync(report)) return failed([why, ...out.trim().split("\n").slice(-MOST_FAULTS)].join("\n    "), seconds);
  const seen = JSON.parse(readFileSync(report, "utf8")) as Seen;
  finish(seen, report, { late, why, code });
  const { faults, count, slow, leftOut, started } = seen;
  const waited = Math.max(0, started - asked) / 1000;
  return { faults: faults.length > MOST_FAULTS ? [...faults.slice(0, MOST_FAULTS), `and ${faults.length - MOST_FAULTS} more`] : faults, count, slow, leftOut, waited, seconds: seconds - waited };
}

function finish(seen: Seen, report: string, { late, why, code }: { late: boolean; why: string; code: number }): void {
  const steps = report + ".steps";
  if (existsSync(steps)) {
    const lines = readFileSync(steps, "utf8").split("\n").slice(0, -1);
    for (const line of lines) {
      const [id = "", ...state] = line.split(" ");
      seen.looks[id]!.state = state.join(" ");
    }
    rmSync(steps);
  }
  if (!late && seen.status === "passed" && code === 0) {
    rmSync(report);
    return;
  }
  writeFileSync(report, JSON.stringify(seen, null, 2));
  const counts = new Map<string, number>();
  for (const { state } of Object.values(seen.looks)) counts.set(state, (counts.get(state) ?? 0) + 1);
  const summary = [...counts].map(([state, number]) => `${number} ${state}`).join(", ");
  seen.faults.unshift(`${why}: ${summary}. Each look and its result: ${relative(process.cwd(), report)}`);
}

const only = ({ browser, number, of }: Share) => [`--project=${browser}`, `--shard=${number}/${of}`];

async function missingBrowsers(browsers: string[]): Promise<string | null> {
  const { out } = await run(bin("playwright"), ["install", "--dry-run", ...browsers]);
  const folders = [...out.matchAll(/Install location:\s+(\S.*)/g)].map((match) => match[1]!.trim()).filter((folder) => !folder.includes("ffmpeg"));
  if (folders.length > 0 && folders.every((folder) => existsSync(folder))) return null;
  return `The browsers that look at the pages aren't on this computer. \`npx playwright install ${browsers.join(" ")}\` gets them.`;
}
