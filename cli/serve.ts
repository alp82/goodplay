import type { ChildProcess } from "node:child_process";
import cluster from "node:cluster";
import { createServer } from "node:net";
import { join } from "node:path";
import { buildsFolder, currentVersion } from "../core/builds.ts";
import { logLine } from "../core/log.ts";

/**
 * Keeps the site running. The server itself is another program, so this one
 * is still there when that one dies or hangs, and starts it again. Told to with
 * SIGHUP, it changes over to the newest build: the new server answers first,
 * and only then the old one ends, once everybody it had has their page.
 */

/** Longer than a page may take. A mail service that doesn't answer can't keep the old server running for ever. */
const FINISH_WITHIN = 12_000;
/** A server that hasn't said for so long that it is well hangs. A page never keeps it busy for more than a moment. */
const LONGEST_SILENCE = 30_000;
/** Before it starts again, twice as long each time. */
const [FIRST_PAUSE, LONGEST_PAUSE] = [500, 30_000];
/** After so long the next crash has nothing to do with the last one. */
const STEADY_AFTER = 60_000;

const [host, port] = [process.env.HOST ?? "127.0.0.1", Number(process.env.PORT ?? 15470)];
/**
 * While they change over, the old and the new server take visitors from one
 * and the same line. With a line of its own each, the old one would turn away
 * whoever still stands in it when it closes. On Windows they can't share.
 */
const canShare = process.platform !== "win32";
cluster.schedulingPolicy = cluster.SCHED_NONE;

interface Running {
  child: ChildProcess;
  /** Since when it answers, or null while it is still starting. */
  since: number | null;
  heardAt: number;
}

let current: Running | null = null;
let isEnding = false;
let pause = FIRST_PAUSE;

function begin(): Promise<Running | null> {
  const [folder, version] = [buildsFolder(), currentVersion(buildsFolder())];
  if (!version) {
    console.error("There is no build yet. Make one with: npm run build");
    return Promise.resolve(null);
  }
  cluster.setupPrimary({ exec: "app/serve.ts", args: [join(folder, version)] });
  // Only this machine can reach the app, like the development server.
  const child = cluster.fork({ NODE_ENV: "production", HOST: host, PORT: String(port) }).process;
  const running: Running = { child, since: null, heardAt: performance.now() };
  return new Promise((resolve) => {
    child.on("message", () => {
      running.heardAt = performance.now();
      if (running.since !== null) return;
      running.since = running.heardAt;
      resolve(running);
    });
    child.once("exit", () => {
      if (running.since === null) resolve(null);
      else if (running === current && !isEnding) void startAgain(running);
    });
  });
}

async function startAgain({ child, since }: Running): Promise<void> {
  current = null;
  if (performance.now() - (since ?? 0) > STEADY_AFTER) pause = FIRST_PAUSE;
  logLine(`The server has ended (${child.signalCode ?? child.exitCode}). It starts again.`);
  await tryAgain();
}

async function tryAgain(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, pause));
  pause = Math.min(pause * 2, LONGEST_PAUSE);
  if (!isEnding) current = await begin();
  if (isEnding) return end();
  if (!current) await tryAgain();
}

function finish({ child }: Running, signal: NodeJS.Signals = "SIGTERM"): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => child.kill("SIGKILL"), FINISH_WITHIN);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill(signal);
  });
}

let changing: Promise<void> | null = null;
/** When the new version doesn't start, the old one goes on. */
async function changeOver(): Promise<void> {
  const before = current;
  if (!before) return;
  if (!canShare) return void before.child.kill("SIGTERM");
  const next = await begin();
  if (!next) return logLine("The new version didn't start, so the one before goes on.");
  current = next;
  pause = FIRST_PAUSE;
  await finish(before);
}

function end(): void {
  isEnding = true;
  if (current) void finish(current).then(() => process.exit(0));
  else process.exit(0);
}

/** Two sites on one port would take each other's visitors without anybody noticing, because our own servers may share it. */
function isFree(): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen({ host, port }, () => probe.close(() => resolve(true)));
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, end);
process.on("SIGHUP", () => {
  changing = (changing ?? Promise.resolve()).then(changeOver);
});

if (!(await isFree())) {
  console.error(`Something else is on port ${port} already.`);
  process.exit(1);
}
current = await begin();
// Whatever is wrong from the start stays wrong, and the server has said what it is.
if (!current && !isEnding) process.exit(1);
if (isEnding) end();
setInterval(() => {
  if (!current || performance.now() - current.heardAt < LONGEST_SILENCE) return;
  logLine("The server hangs.");
  current.child.kill("SIGKILL");
}, 5_000);
