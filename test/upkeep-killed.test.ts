import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { expect, test } from "vitest";
import { databaseUrl } from "../core/config.ts";
import { withDatabase } from "../core/db/client.ts";
import { LOCK } from "../core/db/locks.ts";
import { STEPS, type StepName } from "../core/upkeep/schedule.ts";
import { madeUpAppId } from "../made-up/catalog.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { DAY, stepsOf, upkeepWorld } from "./support/upkeep.ts";

const sql = await testDatabase();
const [{ name }] = await sql<[{ name: string }]>`select current_database() as name`;
const url = withDatabase(databaseUrl(), name);

type World = Awaited<ReturnType<typeof upkeepWorld>>;

/** What a visitor finds, by IGDB's numbers and without scores, which Steam's step changes one game at a time. */
const site = async () => ({
  listed: await sql`select g.igdb_id, c.name, c.release_date, c.genre_ids from catalog c join games g on g.id = c.game_id order by 1`,
  names: await sql`select g.igdb_id, s.normalized from search_names s join games g on g.id = s.game_id order by 1, 2`,
});
/** Everything that a run brings, to compare one that was killed with one that wasn't. */
const everything = async () => ({
  ...(await site()),
  scores: await sql`select g.igdb_id, c.combined, c.players, c.critics, c.player_votes from catalog c join games g on g.id = c.game_id order by 1`,
  matches: await sql`select g.igdb_id, e.source, e.external_id, e.decision from external_ids e join games g on g.id = e.game_id order by 1, 2, 3`,
  values: await sql`
    select g.igdb_id, o.source, o.audience, o.raw_value, o.vote_count from observations o join games g on g.id = o.game_id
    where ended_at is null order by 1, 2, 3`,
  similar: await sql`select g.igdb_id, jsonb_array_length(s.items) as many from similar_games s join games g on g.id = s.game_id order by 1`,
  hidden: await sql`select igdb_id from games where removed_at is not null order by 1`,
  items: await sql`select item, label, read_version, removed_at is null as there from wikidata_items order by 1`,
  articles: await sql`select page_id, read_revision, removed_at is null as there from wikipedia_articles order by 1`,
  reviews: await sql`select page_id, position, reviewer, score from wikipedia_reviews order by 1, 2`,
  shop: await sql`select app_id, age, german from steam_store order by 1`,
  tries: await sql`select app_id, result from steam_checks order by 1`,
});

/** A week later a lot is different everywhere. */
function change({ tables, totals, shop, items, articles, pass }: World): void {
  // By then Steam's shop is asked again about every game too.
  pass(100 * DAY);
  shop.set(madeUpAppId(2), { age: "16" });
  tables.putGame({ id: 1300, name: "Brand New Kettle", slug: "brand-new-kettle", platforms: [6], genres: [12] });
  tables.put("games", { ...tables.table("games").get(9)!, name: "The Falconer's Last Debt" });
  tables.table("games").get(1)!.rating = 91;
  tables.removeGame(35);
  for (const [app, { positive, negative }] of totals) totals.set(app, { positive: positive * 2, negative });
  items[0]!.version += 1;
  items[0]!.labels = { en: "Ashfall Keep", it: "Rocca di Cenere" };
  articles[1]!.revision += 1;
  articles[1]!.text = "{{Video game reviews|IGN=6/10|GSpot=7/10|Edge=8/10}}";
}

function start({ urls, backups, now }: World): ChildProcess {
  const options = JSON.stringify({ url, urls, backups, time: now().toISOString() });
  return spawn(process.execPath, [join(import.meta.dirname, "support/upkeep-process.ts"), options], { stdio: "ignore" });
}

/** What each step asks its source, to know that it is in the middle of it. */
const ASKS: Partial<Record<StepName, string>> = { full: "summary", changes: "updated_at >=", "roll-call": "checksum,url,hypes", wikidata: "VALUES ?item", wikipedia: "pageids" };
/** Where a step that only works in the database is held until it is killed. */
const HELD = [
  ["backup", "fingerprint_answers", "access exclusive"],
  ["rebuild", "search_names", "share"],
  ["rebuild", "similar_games", "share"],
  ["tidy", "imports", "share"],
] as const;

async function end(program: ChildProcess): Promise<void> {
  const exited = once(program, "exit");
  expect(program.exitCode, "it ended by itself").toBeNull();
  program.kill("SIGKILL");
  await exited;
  expect(program.signalCode).toBe("SIGKILL");
}

/** Postgres keeps a dead program's lock until it notices that nobody is there anymore. */
async function lockIsFree(): Promise<void> {
  const held = () => sql`
    select from pg_locks l join pg_database d on d.oid = l.database
    where d.datname = current_database() and l.locktype = 'advisory' and l.objid = ${LOCK.upkeep}`;
  while ((await held()).length > 0) await sleep(10);
}

/** Kills the whole program without a word while it reads its source. */
async function killReading(world: World, step: StepName): Promise<void> {
  const { igdb, steam, wikidata, wikipedia } = world;
  let reached!: () => void;
  const midway = new Promise<void>((resolve) => (reached = resolve));
  igdb.interfere = (endpoint, body) => void (endpoint === "games" && !step.startsWith("wiki") && body.includes(ASKS[step] ?? "nothing") && reached());
  wikidata.interfere = (query) => void (step === "wikidata" && query.includes(ASKS.wikidata!) && reached());
  wikipedia.interfere = (question) => void (step === "wikipedia" && question.has(ASKS.wikipedia!) && reached());
  steam.interfere = (what) => void ((what === "shop" ? step === "store" : step === "steam" && steam.asked.length % 5 === 4) && reached());
  const program = start(world);
  await Promise.race([midway, once(program, "exit")]);
  await end(program);
  await lockIsFree();
  igdb.interfere = steam.interfere = wikidata.interfere = wikipedia.interfere = null;
}

/** Kills it in the middle of its work on a table. */
async function killWriting(world: World, table: string, mode: string): Promise<void> {
  const program = await sql.begin(async (tx) => {
    await tx.unsafe(`lock table ${table} in ${mode} mode`);
    const held = start(world);
    while ((await sql`select from pg_locks where relation = ${table}::regclass and not granted`).length === 0) {
      expect(held.exitCode, `it ended before it touched ${table}`).toBeNull();
      await sleep(10);
    }
    await end(held);
    return held;
  });
  expect(program.killed).toBe(true);
  await lockIsFree();
}

test("killed at every step, it goes on, never leaves half a catalog, and ends with the same data", async () => {
  // How it ends without any trouble.
  const smooth = await upkeepWorld(sql);
  await smooth.run();
  const before = await site();
  change(smooth);
  await smooth.run();
  const [after, wanted] = [await site(), await everything()];
  expect(after).not.toEqual(before);

  await emptyDatabase(sql);
  const world = await upkeepWorld(sql);
  await world.run();
  change(world);
  const seen = [];
  // Changes and the roll call are part of a full import, so they get a run of their own below. A made-up catalog has nothing to audit.
  for (const step of STEPS.filter((name_) => !["changes", "roll-call", "audit"].includes(name_))) {
    const tables = HELD.filter(([held]) => held === step);
    if (tables.length === 0) await killReading(world, step);
    for (const [, table, mode] of tables) await killWriting(world, table, mode);
    const now = await site();
    expect([before, after], `the catalog after a kill in ${step}`).toContainEqual(now);
    seen.push([step, isDeepStrictEqual(now, before) ? "old" : "new"]);
    world.pass(60_000);
  }
  expect(seen).toEqual([["backup", "old"], ["full", "old"], ["wikidata", "old"], ["wikipedia", "old"], ["rebuild", "new"], ["store", "new"], ["steam", "new"], ["tidy", "new"]]);
  await world.run();
  expect(await everything()).toEqual(wanted);
  const killed = await sql<{ step: string; times: number }[]>`select step, count(*)::int as times from upkeep_steps where state = 'killed' group by step`;
  expect(Object.fromEntries(killed.map(({ step, times }) => [step, times]))).toEqual({ backup: 1, full: 1, wikidata: 1, wikipedia: 1, rebuild: 2, store: 1, steam: 1, tidy: 1 });
}, 60_000);

test("killed in the changes and in the roll call, it finds everything all the same", async () => {
  await emptyDatabase(sql);
  const world = await upkeepWorld(sql);
  const { tables, run, pass } = world;
  await run();
  pass(DAY);
  tables.put("games", { ...tables.table("games").get(9)!, name: "The Falconer's Last Debt" });
  // Without a change date and gone without a word: only the roll call finds these two.
  tables.table("games").get(1)!.rating = 91;
  tables.removeGame(35);
  await killReading(world, "changes");
  pass(60_000);
  await killReading(world, "roll-call");
  pass(60_000);
  expect(stepsOf(await run())).toEqual(["roll-call", "rebuild"]);
  expect(await sql`select name from catalog where name like 'The Falconer%'`).toEqual([{ name: "The Falconer's Last Debt" }]);
  expect(await sql`select igdb_id from games where removed_at is not null`).toEqual([{ igdb_id: 35 }]);
  expect(await sql`
    select raw_value from observations o join games g on g.id = o.game_id
    where igdb_id = 1 and audience = 'players' and source = 'igdb' and ended_at is null`).toEqual([{ raw_value: 91 }]);
}, 60_000);

test("two programs started at once: one works, and the site gets one catalog", async () => {
  await emptyDatabase(sql);
  const world = await upkeepWorld(sql);
  const programs = [start(world), start(world)];
  await Promise.all(programs.map((program) => once(program, "exit")));
  expect(programs.map((program) => program.exitCode).toSorted()).toEqual([0, 1]);
  expect(await sql`select state from upkeep_runs`).toEqual([{ state: "done" }]);
  expect(world.igdb.seen.requests.filter((request) => request.startsWith("games "))).toHaveLength(1 + 3);
}, 60_000);
