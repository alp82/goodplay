import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { connect as openSocket } from "node:net";
import { join, relative } from "node:path";
import { ROOT, SCRATCH } from "./files.ts";
import { LOOSE } from "./loose.ts";
import { bin, run, runBig } from "./run.ts";

interface Report {
  startTime: number;
  numTotalTests: number;
  testResults: { name: string; message: string; status: string; startTime: number; endTime: number; assertionResults: { status: string; fullName: string; failureMessages: string[]; location?: { line: number } }[] }[];
}

export interface Tested {
  faults: string[];
  count: number;
  seconds: number;
  /** In the queue for one of the computer's few places. */
  waited: number;
  slow: string[];
  /** What wasn't done here, and why. */
  leftOut?: string | null;
}

/** A file this slow holds up everybody. The clock in test/support/world.ts often helps. */
const SLOW = 15;
/** GitHub needs more than two minutes for the big run. */
const LIMIT = 420;
const MOST_LINES = 12;
const MOST_FAULTS = 20;

/** Runs these test files. A big run waits for its turn. */
export async function test(name: string, files: string[], { isBig = false } = {}): Promise<Tested> {
  mkdirSync(SCRATCH, { recursive: true });
  const report = join(SCRATCH, `${name}.json`);
  rmSync(report, { force: true });
  const args = ["run", ...files, "--reporter=json", "--reporter=./verify/loose.ts", `--outputFile=${report}`, ...(isBig ? [] : ["--maxWorkers=3"])];
  const asked = Date.now();
  const { out, seconds, late } = await (isBig ? runBig : run)(bin("vitest"), args, { limit: LIMIT });
  if (!existsSync(report)) return { faults: [late ? `No end after ${LIMIT} s: a test hangs` : out.trim().split("\n").slice(-MOST_LINES).join("\n    ")], count: 0, seconds, waited: 0, slow: [] };
  const { startTime, numTotalTests, testResults } = JSON.parse(readFileSync(report, "utf8")) as Report;
  const waited = isBig ? Math.max(0, startTime - asked) / 1000 : 0;
  return {
    faults: shortened([...testResults.flatMap(faultsOf), ...looseIn(out)]), count: numTotalTests, seconds: seconds - waited, waited,
    slow: testResults.filter((one) => one.endTime - one.startTime > SLOW * 1000).map((one) => `${relative(ROOT, one.name)} took ${Math.round((one.endTime - one.startTime) / 1000)} s`),
  };
}

/** When the first twenty are mended, the others are often gone as well. */
const shortened = (faults: string[]) => (faults.length > MOST_FAULTS ? [...faults.slice(0, MOST_FAULTS), `and ${faults.length - MOST_FAULTS} more`] : faults);

function faultsOf({ name, message, status, assertionResults }: Report["testResults"][number]): string[] {
  const file = relative(ROOT, name);
  const failed = assertionResults.filter((one) => one.status === "failed");
  // The file broke before any of its tests began.
  if (failed.length === 0) return status === "failed" ? [`${file}: ${short(message) || "it ended before its tests did"}`] : [];
  return failed.map((one) => `${file}: ${one.fullName}\n    ${short(one.failureMessages[0] ?? "failed")}`);
}

const looseIn = (out: string): string[] => out.split("\n").filter((line) => line.startsWith(LOOSE)).map((line) => LOOSE + short(JSON.parse(line.slice(LOOSE.length)) as string));

/** Without the lines that only lead through the test library. */
const short = (message: string) => message.replaceAll(`${ROOT}/`, "").split("\n").filter((line) => line.trim() && !/^\s+at .*node_modules/.test(line)).slice(0, MOST_LINES).join("\n    ");

const PORT = 15474;

/** Starts the database for tests where there is Docker and nobody named another one. Says what is wrong if it can't. */
export async function startDatabase(): Promise<string | null> {
  if (process.env.TEST_DATABASE_URL || (await isOpen(PORT))) return null;
  const { code, out } = await run("docker", ["compose", "up", "-d", "--wait", "test-db"], { limit: 120 });
  return code === 0 ? null : `The database for tests can't be started:\n${out.trim().split("\n").slice(-5).join("\n")}`;
}

const isOpen = (port: number) => new Promise<boolean>((resolve) => {
  const socket = openSocket({ port, host: "127.0.0.1" }, () => {
    socket.destroy();
    resolve(true);
  }).on("error", () => resolve(false));
});
