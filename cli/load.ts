import { type ChildProcess, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { databaseUrl } from "../core/config.ts";
import type { Database } from "../core/db/client.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

/**
 * How long the pages take while strangers ask about long lists of games. It
 * starts the built site beside the one that runs, and takes half a minute.
 */
const flags = readFlags(["fill", "strangers", "games", "port"]);
const [strangers, listLength, port] = [wholeNumber("strangers", flags.strangers) ?? 8, wholeNumber("games", flags.games) ?? 200, wholeNumber("port", flags.port) ?? 15_499];
const SITE = `http://127.0.0.1:${port}`;
/** Pages that need no fingerprint, and still share the server with whoever asks for them. */
const PAGES = ["/about", "/games"];
const [PAGES_ALONE, LISTS_ALONE, UNDER_LOAD_FOR] = [15, 5, 15_000];
/** The strangers are all in one network, and somebody else asks from another one. The site is told so as by a proxy in front of it. */
const FROM = "x-load-from";
const [THEIRS, ANOTHER] = ["203.0.113.7", "198.51.100.1"];

await run(async ({ sql, log }) => {
  if (flags.fill !== undefined) return void log(`${await fill(sql, wholeNumber("fill", flags.fill) ?? 0)} made-up fingerprints added`);
  const games = (await sql<{ id: number }[]>`select game_id as id from fingerprints join catalog using (game_id) order by game_id`).map(({ id }) => id);
  if (games.length < listLength) throw new Error("There are too few fingerprints to say anything.");
  const server = spawn(process.execPath, ["cli/serve.ts"], { stdio: "ignore", env: { ...process.env, DATABASE_URL: databaseUrl(), PORT: String(port), GOODPLAY_PROXY_HEADER: FROM } });
  try {
    log(`${games.length} fingerprints. ${strangers} strangers with ${listLength} games each.`);
    const started = performance.now();
    await until(async () => (await ask(listOf(games))).status === 200);
    log(`The first answer came ${Math.round(performance.now() - started)} ms after the start`);
    const memory = watchMemory(server);
    for (const page of PAGES) log(describe(`${page}, nobody else there`, await repeat(PAGES_ALONE, () => open(page))));
    log(describe("One list, nobody else there", await repeat(LISTS_ALONE, () => ask(listOf(games)))));
    await underLoad(games, log);
    log(`Memory: ${memory()}`);
  } finally {
    server.kill("SIGTERM");
  }
});

interface Took {
  ms: number;
  status: number;
}

async function timed(request: Promise<Response>): Promise<Took> {
  const start = performance.now();
  const response = await request.catch(() => null);
  await response?.arrayBuffer();
  return { ms: performance.now() - start, status: response?.status ?? 0 };
}

function open(page: string): Promise<Took> {
  return timed(fetch(SITE + page));
}

function ask(form: string, network = THEIRS): Promise<Took> {
  return timed(fetch(`${SITE}/taste/games`, { method: "POST", headers: { "content-type": "application/json", [FROM]: network }, body: form }));
}

/** Games picked at random, so that nothing the server remembers helps. */
function listOf(games: number[]): string {
  const picked = new Set<number>();
  while (picked.size < listLength) picked.add(games[Math.floor(Math.random() * games.length)]!);
  return JSON.stringify({ form: { goodplay: "taste", version: 1, traits: {}, games: [...picked].map((id, at) => ({ id, verdict: at % 5 === 4 ? "no" : "loved", at: at + 1 })) } });
}

async function repeat(times: number, work: () => Promise<Took>): Promise<Took[]> {
  const all: Took[] = [];
  for (let turn = 0; turn < times; turn += 1) all.push(await work());
  return all;
}

/** Every stranger sends the next list as soon as the last one is answered, and after a no within a tenth of a second. */
async function underLoad(games: number[], log: (message: string) => void): Promise<void> {
  const end = performance.now() + UNDER_LOAD_FOR;
  const goesOn = () => performance.now() < end;
  const asked: Took[] = [];
  const another: Took[] = [];
  const askAgain = async (network: string, all: Took[]) => {
    while (goesOn()) {
      all.push(await ask(listOf(games), network));
      if (all.at(-1)?.status !== 200) await wait(100);
    }
  };
  const seen = PAGES.map(() => [] as Took[]);
  const readAgain = async (at: number) => {
    while (goesOn()) {
      seen[at]!.push(await open(PAGES[at]!));
      await wait(50);
    }
  };
  await Promise.all([...Array.from({ length: strangers }, () => askAgain(THEIRS, asked)), askAgain(ANOTHER, another), ...PAGES.map((_, at) => readAgain(at))]);
  for (const [at, page] of PAGES.entries()) log(describe(`${page}, with them`, seen[at]!));
  log(describe("Their lists", asked.filter(({ status }) => status === 200)));
  log(describe("Turned away", asked.filter(({ status }) => status !== 200)));
  log(describe("Lists of somebody else", another));
}

function describe(name: string, all: Took[]): string {
  const times = all.map(({ ms }) => ms).toSorted((a, b) => a - b);
  const at = (share: number) => `${Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))] ?? 0)} ms`.padStart(8);
  const others = Object.entries(Object.groupBy(all, ({ status }) => status)).filter(([status]) => status !== "200").map(([status, some]) => `${some?.length} × ${status}`);
  return `${name.padEnd(32)} ${String(all.length).padStart(5)}  middle ${at(0.5)}  95% under ${at(0.95)}  slowest ${at(1)}${others.length > 0 ? `  (${others.join(", ")})` : ""}`;
}

async function until(isThere: () => Promise<boolean>): Promise<void> {
  for (let tries = 0; tries < 300; tries += 1) {
    if (await isThere()) return;
    await wait(100);
  }
  throw new Error("The site doesn't answer. Is there a build? Make one with: npm run build");
}

/** The most that the site took so far, read from the system. Only Linux tells it this way. */
function watchMemory(server: ChildProcess): () => string {
  return () => {
    try {
      const children = readFileSync(`/proc/${server.pid}/task/${server.pid}/children`, "utf8").trim().split(" ");
      const [now, most] = ["VmRSS", "VmHWM"].map((name) => Math.round(Number(new RegExp(`${name}:\\s+(\\d+)`).exec(readFileSync(`/proc/${children[0]}/status`, "utf8"))?.[1]) / 1000));
      return `${now} MB now, ${most} MB at most`;
    } catch {
      return "unknown on this system";
    }
  };
}

/** Fingerprints for the best known games without one, made from real ones with their scores changed a little. */
async function fill(sql: Database, upTo: number): Promise<number> {
  const [{ name }] = await sql<[{ name: string }]>`select current_database() as name`;
  if (name === "goodplay") throw new Error("Made-up fingerprints never go into the real catalog. Name a copy in DATABASE_URL.");
  const added = await sql`
    with real as (select *, row_number() over (order by game_id) - 1 as at, count(*) over () as all from fingerprints where answers > 0),
    next as (
      select c.game_id, row_number() over (order by c.popularity desc, c.game_id) - 1 as at from catalog c
      where not exists (select from fingerprints f where f.game_id = c.game_id) and not exists (select from fingerprint_families f where f.game_id = c.game_id)
      limit greatest(0, ${upTo} - (select count(*) from fingerprints)))
    insert into fingerprints (version, game_id, state, disputed, answers, traits, unknown, calculated_at)
    select real.version, next.game_id, real.state, real.disputed, real.answers,
      (select jsonb_object_agg(key, case when jsonb_typeof(value) = 'number' then to_jsonb(least(10, greatest(0, value::text::numeric + (hashtext(key || next.game_id) % 2)))) else value end) from jsonb_each(real.traits)),
      real.unknown, now()
    from next join real on real.at = next.at % real.all`;
  return added.count;
}
