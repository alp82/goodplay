import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
// Only the type: with the program behind it, every run of verify would start later.
import type { Seen } from "../test/browser/support/reporter.ts";
import { SCRATCH } from "./files.ts";
import { EVERYTHING, type Plan } from "./plan.ts";
import { bin, run, runBig } from "./run.ts";
import type { Tested } from "./tests.ts";
import { FOLDER } from "./weight.ts";

/** Each look ends by itself after a minute and a half. GitHub has fewer cores and needs a few minutes for all of them. */
const LIMIT = 600;
const BROWSERS = ["chromium", "firefox", "webkit"];
const MOST_FAULTS = 15;

const failed = (fault: string, seconds = 0): Tested => ({ faults: [fault], count: 0, seconds, waited: 0, slow: [] });
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Opens these pages in browsers and walks through them. test/browser/ says how. */
export async function look(looks: Plan["looks"], isBuilt: boolean): Promise<Tested> {
  const missing = await missingBrowsers();
  if (missing) return failed(missing);
  const report = join(SCRATCH, `looks-${process.pid}.json`);
  mkdirSync(SCRATCH, { recursive: true });
  // Playwright holds this against the file, the name and the tags of each test, such as "@game".
  const some = looks.map(({ name }) => (name.includes("/") ? escaped(name.replace(/^test\/browser\//, "")) : `@${escaped(name)}(?![\\w-])`));
  const args = ["test", ...(looks[0]!.name === EVERYTHING ? [] : ["--grep", some.join("|")])];
  const asked = Date.now();
  const { out, seconds, late } = await runBig(bin("playwright"), args, { limit: LIMIT, env: { GOODPLAY_REPORT: report, ...(isBuilt && { GOODPLAY_BUILT: FOLDER }) } });
  if (!existsSync(report)) return failed(late ? `No end after ${LIMIT} s: a page hangs` : out.trim().split("\n").slice(-MOST_FAULTS).join("\n    "), seconds);
  const { faults, count, slow, leftOut, started } = JSON.parse(readFileSync(report, "utf8")) as Seen;
  rmSync(report);
  const waited = Math.max(0, started - asked) / 1000;
  return { faults: faults.length > MOST_FAULTS ? [...faults.slice(0, MOST_FAULTS), `and ${faults.length - MOST_FAULTS} more`] : faults, count, slow, leftOut, waited, seconds: seconds - waited };
}

async function missingBrowsers(): Promise<string | null> {
  const { out } = await run(bin("playwright"), ["install", "--dry-run", ...BROWSERS]);
  const folders = [...out.matchAll(/Install location:\s+(\S.*)/g)].map((match) => match[1]!.trim()).filter((folder) => !folder.includes("ffmpeg"));
  if (folders.length > 0 && folders.every((folder) => existsSync(folder))) return null;
  return `The browsers that look at the pages aren't on this computer. \`npx playwright install ${BROWSERS.join(" ")}\` gets them.`;
}
