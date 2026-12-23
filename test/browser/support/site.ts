import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { connect, dropDatabase, withDatabase } from "../../../core/db/client.ts";
import { describeCatalog } from "../../support/described.ts";
import { copyMadeUpCatalog } from "../../support/made-up.ts";
import { TEST_SERVER } from "../../support/server.ts";

/**
 * The site for one run of the browser tests: the finished pages, a server on a
 * free port, and a copy of the made-up catalog. It says its address on a line of
 * its own. It is a program of its own, because it has to clear away what it made
 * in whatever way the run ends: it goes when the pipe from the run breaks.
 */
const bin = (name: string) => join("node_modules/.bin", name);
/** A build that somebody made already, such as `npm run verify`. */
const made = process.env.GOODPLAY_BUILT;
const folder = made ?? join("node_modules/.cache/pages", `build-${process.pid}`);
let database: string | undefined;
let server: ChildProcess | undefined;

async function end(code: number): Promise<never> {
  server?.kill("SIGKILL");
  if (database) await dropDatabase(TEST_SERVER, database);
  if (!made) rmSync(folder, { recursive: true, force: true });
  process.exit(code);
}

function build(): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin("react-router"), ["build"], { env: { ...process.env, GOODPLAY_BUILD: folder, NODE_ENV: "production" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => (out += text));
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`The site can't be built:\n${out.slice(-2000)}`))));
  });
}

async function fill(): Promise<string> {
  database = await copyMadeUpCatalog(TEST_SERVER);
  const url = withDatabase(TEST_SERVER, database);
  const sql = connect(url, { max: 1 });
  await describeCatalog(sql);
  await sql.end();
  return url;
}

const freePort = () => new Promise<number>((resolve) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address() as { port: number };
    probe.close(() => resolve(port));
  });
});

/** The way `npm start` serves a build. */
const serves = existsSync("app/serve.ts") ? [process.execPath, "app/serve.ts", folder] : [bin("react-router-serve"), join(folder, "server/index.js")];

/** Gives the address, or null when somebody else took the port in between. */
async function serve(url: string): Promise<string | null> {
  const port = await freePort();
  const env = { ...process.env, NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port), DATABASE_URL: url, GOODPLAY_DATABASE: "", GOODPLAY_CONNECTIONS: "6" };
  const child = spawn(serves[0]!, serves.slice(1), { env, stdio: ["ignore", "pipe", "pipe"] });
  server = child;
  // What breaks on the server is worth reading. An address that leads nowhere is asked for on purpose.
  child.stderr.setEncoding("utf8").on("data", (text: string) => text.includes("No route matches URL") || process.stderr.write(text));
  return new Promise((resolve) => {
    child.stdout.on("data", (text) => /https?:\/\//.test(String(text)) && resolve(`http://127.0.0.1:${port}`));
    child.on("exit", () => resolve(null));
  });
}

process.stdin.resume().on("end", () => void end(0));
// Ctrl+C is for the run, which then lets go of this.
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => {});
try {
  const [url] = await Promise.all([fill(), made ? undefined : build()]);
  const address = (await serve(url)) ?? (await serve(url));
  if (!address) throw new Error("The server doesn't start.");
  // The first answer of all takes longer, because all fingerprints are read for it.
  for (const path of ["/", "/feel", "/draw", "/for-you"]) await fetch(address + path);
  console.log(JSON.stringify({ address }));
} catch (error) {
  console.error((error as Error).message);
  await end(1);
}
