import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { ROOT } from "./files.ts";

export interface Ran {
  code: number;
  out: string;
  seconds: number;
  /** It was stopped because it took longer than its limit. */
  late: boolean;
}

const STOPS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/** Runs a program and keeps what it says. It never outlives its limit, and neither does what it started. */
export function run(command: string, args: string[], { limit = 120, env = {}, cwd = ROOT }: { limit?: number; env?: Record<string, string>; cwd?: string } = {}): Promise<Ran> {
  return new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let [out, late] = ["", false];
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text: string) => (out += text));
    const timer = setTimeout(() => {
      late = true;
      stopGroup(child.pid);
    }, limit * 1000);
    // Ctrl+C, and a limit that somebody else has set, reach only this program, because the other one has a group of its own.
    const stop = () => {
      stopGroup(child.pid);
      process.exit(130);
    };
    for (const signal of STOPS) process.once(signal, stop);
    const end = (code: number) => {
      clearTimeout(timer);
      for (const signal of STOPS) process.off(signal, stop);
      resolve({ code, out, late, seconds: (performance.now() - start) / 1000 });
    };
    child.on("error", (error) => {
      out += error.message;
      end(127);
    });
    child.on("close", (code) => end(code ?? 1));
  });
}

function stopGroup(pid: number | undefined): void {
  try {
    if (pid) process.kill(-pid, "SIGKILL");
  } catch {
    // It has ended by itself.
  }
}

export const bin = (name: string): string => join(ROOT, "node_modules/.bin", name);

/**
 * A computer that several people and agents work on can have a program called
 * `heavy` that hands out its few places for big jobs. Where there is none, or
 * when this already runs in such a place, the job starts at once.
 */
const heavy = (process.env.PATH ?? "").split(delimiter).map((folder) => join(folder, "heavy")).find((path) => existsSync(path));
export const mustQueue = heavy !== undefined && !process.env.HEAVY_SLOT;

/** So long a big job may stand in the queue before it is given up, in seconds. */
const LONGEST_QUEUE = 3600;

export function runBig(command: string, args: string[], { limit = 300, env = {} }: { limit?: number; env?: Record<string, string> } = {}): Promise<Ran> {
  if (!mustQueue) return run(command, args, { limit, env });
  return run(heavy!, ["timeout", String(limit), command, ...args], { limit: limit + LONGEST_QUEUE, env });
}
