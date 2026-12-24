import { type ChildProcess, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { createServer as createAnswers } from "node:http";
import { type AddressInfo, createServer } from "node:net";
import { join } from "node:path";
import { connect, dropDatabase, withDatabase } from "../../../core/db/client.ts";
import { startFakeMailbox } from "../../../made-up/fake-mailbox.ts";
import { describeCatalog } from "../../support/described.ts";
import { clearLeftovers } from "../../support/leftovers.ts";
import { addressOfSite, copyMadeUpCatalog } from "../../support/made-up.ts";
import { OWNER } from "../../support/owner.ts";
import { TEST_SERVER } from "../../support/server.ts";
import { ITS_PLANET_IS_MADE, type PlanetSite, preparePlanet } from "./planet.ts";
import { NETWORK, type Site } from "./start.ts";

/**
 * The site for one run of the browser tests: the finished pages, a server on a
 * free port, a copy of the made-up catalog, and a mailbox that sends nothing on.
 * A second server has more games, enough for a planet.
 * It says its addresses on a line of its own. It is a program of its own, because it has to clear away what it made
 * in whatever way the run ends: it goes when the pipe from the run breaks.
 */
const bin = (name: string) => join("node_modules/.bin", name);
/** A build that somebody made already, such as `npm run verify`. */
const made = process.env.GOODPLAY_BUILT;
const folder = made ?? join("node_modules/.cache/pages", `build-${process.pid}`);
/** So often the mailbox, which waits two seconds itself, is asked for a mail. */
const PATIENCE = 5;
let database: string | undefined;
let planet: PlanetSite | undefined;
const servers: ChildProcess[] = [];

async function end(code: number): Promise<never> {
  for (const server of servers) server.kill("SIGKILL");
  for (const name of [database, planet?.database]) if (name) await dropDatabase(TEST_SERVER, name);
  planet?.clear();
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
  const sql = connect(withDatabase(TEST_SERVER, database), { max: 1 });
  await describeCatalog(sql);
  const address = await addressOfSite(sql);
  await sql.end();
  return address;
}

const freePort = () => new Promise<number>((resolve) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address() as { port: number };
    probe.close(() => resolve(port));
  });
});

const mailbox = await startFakeMailbox();
const given = new Map<string, number>();
/** Each mail is handed out once, so that nobody takes the link from before for the one that is still on its way. */
async function nextMail(to: string): Promise<string> {
  const count = (given.get(to) ?? 0) + 1;
  given.set(to, count);
  for (let tries = 1; ; tries += 1) {
    try {
      return (await mailbox.newest(to, count)).text;
    } catch (error) {
      if (tries === PATIENCE) throw error;
    }
  }
}
/** Gives the next mail to an address, as in `/somebody@goodplay.example`. */
const mails = createAnswers((request, response) => {
  nextMail(decodeURIComponent(request.url!.slice(1))).then((text) => response.end(text), (error: Error) => response.writeHead(404).end(error.message));
}).listen(0, "127.0.0.1");

/** Beside what test/support/server.ts sets for all tests. Google and Discord are never asked. */
const ACCOUNTS = { GOODPLAY_URL: "", GOODPLAY_PROXY_HEADER: NETWORK, SMTP_URL: mailbox.url };

/** Gives the address once the server has said something, or null when somebody else took the port in between. */
async function tryToServe(url: string, own: Record<string, string>, says: RegExp): Promise<string | null> {
  const port = await freePort();
  const env = { ...process.env, NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port), DATABASE_URL: url, GOODPLAY_DATABASE: "", GOODPLAY_CONNECTIONS: "6", ...ACCOUNTS, ...OWNER, ...own };
  const child = spawn(process.execPath, ["app/serve.ts", folder], { env, stdio: ["ignore", "pipe", "pipe"] });
  servers.push(child);
  // What breaks on the server is worth reading. An address that leads nowhere is asked for on purpose.
  child.stderr.setEncoding("utf8").on("data", (text: string) => text.includes("No route matches URL") || process.stderr.write(text));
  return new Promise((resolve) => {
    child.stdout.on("data", (text) => says.test(String(text)) && resolve(`http://127.0.0.1:${port}`));
    child.on("exit", () => resolve(null));
  });
}

async function serve(url: string, own: Record<string, string> = {}, says = /https?:\/\//): Promise<string> {
  const address = (await tryToServe(url, own, says)) ?? (await tryToServe(url, own, says));
  if (!address) throw new Error("The server doesn't start.");
  return address;
}

/** A thread of the server puts the games of each word in order. Until then "Find by feel" has no planet. */
async function untilWordsStand(address: string): Promise<void> {
  for (let look = 0; look < 240; look += 1) {
    if ((await (await fetch(`${address}/feel`)).text()).includes('href="/planet/words/')) return;
    await new Promise((resolve) => void setTimeout(resolve, 250));
  }
  throw new Error("The planet of words doesn't come.");
}

process.stdin.resume().on("end", () => void end(0));
// Ctrl+C is for the run, which then lets go of this.
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => {});
try {
  await clearLeftovers(TEST_SERVER).catch(() => {});
  const planets = preparePlanet().then((ready) => (planet = ready));
  const [url, round] = await Promise.all([fill(), planets, made ? undefined : build()]);
  const [address, withPlanet] = await Promise.all([serve(url), serve(round.url, round.settings, ITS_PLANET_IS_MADE)]);
  // The first answer of all takes longer, because all fingerprints are read for it.
  for (const path of ["/", "/feel", "/which-game", "/for-you"]) await fetch(address + path);
  await untilWordsStand(withPlanet);
  console.log(JSON.stringify({ address, planet: withPlanet, mails: `http://127.0.0.1:${(mails.address() as AddressInfo).port}`, files: join(folder, "client") } satisfies Site));
} catch (error) {
  console.error((error as Error).message);
  await end(1);
}
