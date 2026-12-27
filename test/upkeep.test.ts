import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import * as expiry from "../core/accounts/expiry.ts";
import { LOCK, withLock } from "../core/db/locks.ts";
import { keepAudit, lastOverLimit, runAudit } from "../core/audit/index.ts";
import { importChanges } from "../core/igdb/import.ts";
import { FORGET_RUNS } from "../core/upkeep/run.ts";
import { pauseAfter } from "../core/upkeep/schedule.ts";
import { describeStatus, readProblems } from "../core/upkeep/status.ts";
import { madeUpAppId } from "../made-up/catalog.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { madeUpSources } from "./support/sources.ts";
import { DAY, HOUR, stepsOf, upkeepWorld } from "./support/upkeep.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

const MINUTES = 5 * 60_000;
/** Sources that nobody can reach, for a test that isn't about them. */
const unreachable = "http://127.0.0.1:9";
const offline = madeUpSources({ igdb: { apiUrl: unreachable, tokenUrl: unreachable, credentials: { clientId: "a", clientSecret: "b" } }, steam: unreachable, wikidata: unreachable, wikipedia: unreachable });

const listed = async () => (await sql<{ n: number }[]>`select count(*)::int as n from catalog`)[0]!.n;
/** Upkeep of a made-up catalog is never looked at by a monitor, so the tests call it a real one while they look. */
async function asReal<T>(look: () => Promise<T>): Promise<T> {
  await sql`update catalog_origin set origin = 'igdb'`;
  try {
    return await look();
  } finally {
    await sql`update catalog_origin set origin = 'made-up'`;
  }
}

describe("what is due", () => {
  test("a first run fills an empty database, and another one right after it finds nothing to do", async () => {
    const { run, pass } = await upkeepWorld(sql);
    await sql`insert into account_tries (key, tries, ends_at) values ('expired', 1, now() - interval '1 minute')`;
    const first = await run();
    expect(await sql`select from account_tries where key = 'expired'`).toHaveLength(0);
    expect(first.state).toBe("done");
    expect(stepsOf(first)).toEqual(["backup", "full", "wikidata", "wikipedia", "rebuild", "store", "steam", "tidy"]);
    expect(await listed()).toBeGreaterThan(20);
    expect((await sql`select from external_ids where source = 'wikidata' and decision = 'verified'`).length).toBeGreaterThan(3);
    expect(await sql`select from observations where source = 'steam' and ended_at is null`).toHaveLength(17);
    expect(await sql`select from observations where source = 'wikipedia' and ended_at is null`).toHaveLength(2);
    pass(HOUR);
    expect(await run()).toMatchObject({ state: "done", steps: [] });
    expect(await sql`select state, (select count(*)::int from upkeep_steps where run_id = r.id) as steps from upkeep_runs r order by id`).toEqual([
      { state: "done", steps: 8 }, { state: "done", steps: 0 },
    ]);
  });

  test("changes come every six hours, the roll call and a backup every day, everything every week", async () => {
    const { run, pass } = await upkeepWorld(sql);
    await run();
    const seen: Record<number, string[]> = {};
    let hours = 0;
    for (const then of [6, 24, 72, 168]) {
      pass((then - hours) * HOUR);
      hours = then;
      seen[then] = stepsOf(await run()).filter((step) => step !== "steam");
    }
    expect(seen[6]).toEqual(["changes", "rebuild"]);
    expect(seen[24]).toEqual(["backup", "changes", "roll-call", "rebuild"]);
    expect(seen[72]).toEqual(["backup", "changes", "roll-call", "wikidata", "rebuild"]);
    // A full import brings the changes and calls the roll along the way.
    expect(seen[168]).toEqual(["backup", "full", "wikidata", "wikipedia", "rebuild", "tidy"]);
  });

  test("after a month without any run, one run does it all", async () => {
    const { run, pass, tables } = await upkeepWorld(sql);
    await run();
    pass(30 * DAY);
    tables.putGame({ id: 1300, name: "Brand New Kettle", slug: "brand-new-kettle", platforms: [6] });
    expect(stepsOf(await run())).toEqual(["backup", "full", "wikidata", "wikipedia", "rebuild", "steam", "tidy"]);
    expect(await sql`select from catalog where name = 'Brand New Kettle'`).toHaveLength(1);
  });

  test("an import that a person ran counts, and its games are calculated", async () => {
    const { run, pass, now, tables, urls } = await upkeepWorld(sql);
    await run();
    pass(7 * HOUR);
    tables.put("games", { ...tables.table("games").get(9)!, name: "The Falconer's Last Debt" });
    await importChanges({ sql, client: madeUpSources(urls).igdb(), origin: "made-up", now });
    pass(HOUR);
    expect(stepsOf(await run()).filter((step) => step !== "steam")).toEqual(["rebuild"]);
    expect(await sql`select from catalog where name = 'The Falconer''s Last Debt'`).toHaveLength(1);
  });

  test("a migration alone makes one rebuild due", async () => {
    const { run, now, pass } = await upkeepWorld(sql);
    await run();
    pass(MINUTES);
    await sql`update migrations set applied_at = ${now()} where name = (select max(name) from migrations)`;
    pass(MINUTES);
    expect(stepsOf(await run())).toEqual(["rebuild"]);
    pass(MINUTES);
    expect(stepsOf(await run())).toEqual([]);
  });

  test("a step can be asked for by hand", async () => {
    const { run, pass } = await upkeepWorld(sql);
    await run();
    pass(MINUTES);
    expect(stepsOf(await run({ force: ["backup", "roll-call"] }))).toEqual(["backup", "roll-call", "rebuild"]);
  });
});

describe("when a source fails", () => {
  test("the others go on, and it is tried again after a pause that grows", async () => {
    const { run, pass, igdb } = await upkeepWorld(sql);
    await run();
    pass(DAY);
    igdb.interfere = () => ({ status: 503 });
    const broken = await run();
    expect(broken.state).toBe("failed");
    expect(stepsOf(broken)).toEqual(expect.arrayContaining(["backup", "changes failed", "roll-call failed"]));
    expect(broken.steps.find(({ step }) => step === "changes")!.error).toContain("503");

    const tries: number[] = [];
    for (let quarter = 1; quarter <= 16; quarter += 1) {
      pass(15 * 60_000);
      if (stepsOf(await run()).includes("changes failed")) tries.push(quarter);
    }
    // After 15 minutes, then 30, then one hour, then two.
    expect(tries).toEqual([1, 3, 7, 15]);
    expect(pauseAfter(50)).toBe(12 * HOUR);

    igdb.interfere = null;
    pass(DAY);
    expect(await run()).toMatchObject({ state: "done" });
    expect(await asReal(() => readProblems(sql))).not.toContainEqual(expect.objectContaining({ what: expect.stringContaining("failed") }));
  });

  test("one failure is no alarm, and three in a row are", async () => {
    const { run, pass, igdb, now } = await upkeepWorld(sql);
    await run();
    expect(await asReal(() => readProblems(sql, now()))).toEqual([]);
    pass(6 * HOUR);
    igdb.interfere = () => ({ status: 500 });
    await run();
    expect(await asReal(() => readProblems(sql, now()))).toEqual([]);
    for (let count = 0; count < 2; count += 1) {
      pass(HOUR);
      await run();
    }
    const [problem] = await asReal(() => readProblems(sql, now()));
    expect(problem).toMatchObject({ what: expect.stringContaining("IGDB, changes failed 3 times in a row"), todo: expect.stringContaining("--now=changes") });
  });

  test("Steam's refusals end its step and nothing else, and its totals stay", async () => {
    const { run, pass, steam } = await upkeepWorld(sql);
    await run();
    pass(50 * DAY);
    steam.interfere = () => ({ status: 429 });
    const report = await run();
    expect(stepsOf(report)).toEqual(["backup", "full", "wikidata", "wikipedia", "rebuild", "steam failed", "tidy"]);
    expect(report.steps.find(({ step }) => step === "steam")!.error).toContain("refused by Steam after 6 calls");
    expect(await sql`select from observations where source = 'steam' and ended_at is null`).toHaveLength(17);
  });

  test("missing keys are named, and what needs no keys is done", async () => {
    const { run, urls } = await upkeepWorld(sql);
    const report = await run({
      sources: { ...madeUpSources(urls), igdb: () => { throw new Error("IGDB_CLIENT_ID is not set."); } },
    });
    expect(stepsOf(report)).toEqual(["backup", "full failed", "wikidata", "wikipedia", "rebuild", "tidy"]);
    expect(await sql`select error from upkeep_steps where state = 'failed'`).toEqual([{ error: "IGDB_CLIENT_ID is not set." }]);
  });
});

describe("numbers that look wrong", () => {
  test("a broken answer stops the step, changes nothing on the site, and a person can accept it", async () => {
    const { run, pass, tables, now } = await upkeepWorld(sql);
    await run();
    const before = await sql`select * from catalog order by game_id`;
    pass(7 * DAY);
    for (const game of tables.table("games").values()) delete game.genres;
    const report = await run();
    expect(report.state).toBe("failed");
    expect(stepsOf(report)).toContain("full doubted");
    expect(await sql`select genre_ids from catalog order by game_id`).toEqual(before.map(({ genre_ids }) => ({ genre_ids })));
    const [problem] = await asReal(() => readProblems(sql, now()));
    expect(problem).toMatchObject({ what: expect.stringMatching(/IGDB sent \d+ of \d+ games without their genres/), todo: expect.stringContaining("--accept=full") });

    pass(MINUTES);
    expect(stepsOf(await run({ accept: ["full"] }))).toEqual(["full", "rebuild"]);
    expect(await sql`select from catalog where genre_ids <> '{}'`).toHaveLength(0);
    expect(await asReal(() => readProblems(sql, now()))).toEqual([]);
  });

  test("a rebuild that loses much of the catalog is taken back whole", async () => {
    const { run, pass, now } = await upkeepWorld(sql);
    await run();
    const before = await sql`select * from catalog order by game_id`;
    const names = await sql`select * from search_names order by game_id, normalized`;
    await sql`update games set removed_at = now() where igdb_id between 10 and 30`;
    pass(DAY);
    const report = await run({ force: ["rebuild"], sources: offline });
    expect(report.steps.find(({ step }) => step === "rebuild")).toMatchObject({ state: "doubted", error: expect.stringMatching(/Of \d+ listed games only \d+/) });
    expect(await sql`select * from catalog order by game_id`).toEqual(before);
    expect(await sql`select * from search_names order by game_id, normalized`).toEqual(names);
    expect((await asReal(() => readProblems(sql, now())))[0]!.todo).toContain("--accept=rebuild");
  });
});

describe("the audit", () => {
  /** The audit looks for real games. None of the made-up ones is among them, so it always finds too many missing. */
  async function realWorld() {
    const world = await upkeepWorld(sql);
    return { ...world, run: () => world.run({ sources: { ...madeUpSources(world.urls), origin: "igdb" } }) };
  }
  const audits = async () => (await sql`select from audits`).length;

  test("follows each rebuild, and doesn't start again while nothing has changed", async () => {
    const { run, pass } = await realWorld();
    expect(stepsOf(await run())).toEqual(["backup", "full", "wikidata", "wikipedia", "rebuild", "audit", "store", "steam", "tidy"]);
    pass(HOUR);
    expect(await run()).toMatchObject({ state: "done", steps: [] });
    expect(await audits()).toBe(1);
    pass(5 * HOUR);
    expect(stepsOf(await run()).filter((step) => step !== "steam")).toEqual(["changes", "rebuild", "audit"]);
    expect(await audits()).toBe(2);
  });

  test("that never came to its end is done in the next run", async () => {
    const { run, pass } = await realWorld();
    await run();
    // It notes what it has counted as the last thing.
    await sql`delete from audits`;
    pass(HOUR);
    expect(stepsOf(await run())).toEqual(["audit"]);
  });

  test("that counts too many of something says so, stops nothing, and is content once there are fewer", async () => {
    const { run, now } = await realWorld();
    const report = await run();
    expect(report).toMatchObject({ state: "done", steps: expect.arrayContaining([expect.objectContaining({ step: "audit", state: "done", error: null })]) });
    expect(await listed()).toBeGreaterThan(20);
    const { ok, lines } = await describeStatus(sql, now());
    expect(ok).toBe(false);
    expect(lines).toContainEqual(expect.stringMatching(/^Audit\s+0 min ago\s+nothing to do\s+\d+ above their limit$/));
    expect(lines).toContainEqual(expect.stringMatching(/^! Famous games that are missing or wrong: \d+, and the limit is 10\./));

    // Somebody mends most of it. What is left can wait.
    const audit = await runAudit(sql, now());
    const keep = (countOf: (line: (typeof audit.lines)[number]) => number) => keepAudit(sql, { ...audit, lines: audit.lines.map((line) => ({ ...line, count: countOf(line) })) }, now());
    await keep((line) => (["games", "prominent"].includes(line.key) ? line.most + 1 : line.most));
    const later = await describeStatus(sql, now());
    expect(later.ok).toBe(true);
    expect(later.lines[0]).toBe("All is well. 2 things can wait, see below.");
    expect(later.lines).toContainEqual(expect.stringMatching(/^- Famous games that are missing or wrong: 11, and the limit is 10\.\n  This can wait\. /));
    await keep((line) => line.most);
    expect(await lastOverLimit(sql)).toEqual([]);
    expect(await readProblems(sql, now())).toEqual([]);
  });

  test("has nothing to do in a made-up catalog", async () => {
    const { run } = await upkeepWorld(sql);
    expect(stepsOf(await run())).not.toContain("audit");
    expect(await audits()).toBe(0);
  });
});

describe("several at once", () => {
  test("of two runs only one works", async () => {
    const { run, igdb } = await upkeepWorld(sql);
    const results = await Promise.allSettled([run(), run()]);
    expect(results.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
    expect(results.find((result) => result.status === "rejected")!.reason).toMatchObject({ message: "Another upkeep is at work on this database." });
    expect(igdb.seen.requests.filter((request) => request.startsWith("genres "))).toHaveLength(1 + 1);
    expect(await sql`select state from upkeep_runs`).toEqual([{ state: "done" }]);
  });

  test("a step that a person does by hand right now is left for the next run, and is no failure", async () => {
    const { run, pass } = await upkeepWorld(sql);
    await run();
    pass(6 * HOUR);
    const report = await withLock(sql, LOCK.import, "", () => run());
    expect(stepsOf(report)).toEqual(expect.arrayContaining(["changes stopped"]));
    expect(report.state).toBe("done");
    pass(60_000);
    expect(stepsOf(await run())).toEqual(expect.arrayContaining(["changes", "rebuild"]));
  });

  test("a run that was asked to stop ends at a safe point, and the next one goes on", async () => {
    const { run, pass, igdb } = await upkeepWorld(sql);
    const stop = new AbortController();
    igdb.interfere = (endpoint) => {
      if (endpoint === "keywords") stop.abort();
      return undefined;
    };
    expect(await run({ signal: stop.signal })).toMatchObject({ state: "stopped" });
    expect(await listed()).toBe(0);
    igdb.interfere = null;
    pass(60_000);
    expect(stepsOf(await run())).toEqual(["full", "wikidata", "wikipedia", "rebuild", "store", "steam", "tidy"]);
    expect(await sql`select count(*)::int as n from imports`).toEqual([{ n: 1 }]);
  });
});

describe("the status", () => {
  test("says in about ten lines how old everything is and what comes next", async () => {
    const { run, pass, now } = await upkeepWorld(sql);
    await run();
    pass(5 * HOUR);
    const { ok, lines } = await asReal(() => describeStatus(sql, now()));
    expect(ok).toBe(true);
    expect(lines).toHaveLength(12);
    expect(lines[0]).toBe("All is well.");
    expect(lines[2]).toMatch(/^IGDB, everything\s+5 h ago\s+next in 7 days\s+0 gone, 39 stored, \d+ requests$/);
    expect(lines[6]).toMatch(/^Wikipedia\s+5 h ago\s+next in 7 days\s+4 read, 4 listed, \d+ requests$/);
    expect(lines[9]).toMatch(/^Steam shop\s+5 h ago\s+nothing to do\s+14 ages, 16 asked, 1 calls, 14 german$/);
    expect(lines[10]).toMatch(/^Steam totals\s+5 h ago\s+nothing to do\s+17 games, 0 due, oldest total 5 h ago$/);
    expect(lines[11]).toMatch(/^Last run\s+5 h ago\s+done, 8 steps/);
  });

  test("says that upkeep never ran, and later that it stopped running", async () => {
    const { run, pass, now } = await upkeepWorld(sql);
    await sql`insert into catalog_origin (origin) values ('made-up')`;
    expect((await asReal(() => readProblems(sql, now())))[0]!.what).toBe("Upkeep has never run on this database.");
    await run();
    pass(30 * DAY);
    const { ok, lines } = await asReal(() => describeStatus(sql, now()));
    expect(ok).toBe(false);
    expect(lines[0]).toBe("NOT WELL: 8 things need you, see below.");
    expect(lines).toContain("! Backup was last done 30 days ago.\n  Is the timer still running? See docs/upkeep.md.");
  });

  test("isn't well in a new place until it has run there, and then makes a backup at once", async () => {
    const { run, pass, now } = await upkeepWorld(sql);
    await run();
    pass(HOUR);
    expect(await asReal(() => readProblems(sql, now()))).toEqual([]);
    await sql.unsafe(FORGET_RUNS);
    expect((await asReal(() => readProblems(sql, now()))).map(({ what }) => what)).toEqual(["Upkeep has never run on this database."]);
    const { steps } = await run();
    expect(steps[0]).toMatchObject({ step: "backup", state: "done" });
    // What the sources have sent is still good, so none of them is asked again.
    expect(steps.map(({ step }) => step)).not.toContain("full");
    expect(await asReal(() => readProblems(sql, now()))).toEqual([]);
  });

  test("notices a step that hangs and one that is killed every time", async () => {
    const { run, pass, now } = await upkeepWorld(sql);
    await run();
    await sql`insert into upkeep_steps (run_id, step, state, started_at) select 1, 'rebuild', 'killed', ${now()} from generate_series(1, 3)`;
    expect((await asReal(() => readProblems(sql, now())))[0]!.what).toBe("Rebuild was killed 3 times and never came to its end.");
    await sql`insert into upkeep_steps (run_id, step, state, started_at) values (1, 'steam', 'running', ${now()})`;
    pass(4 * HOUR);
    expect((await asReal(() => readProblems(sql, now()))).map(({ what }) => what)).toContain("Steam totals has been running since 4 h ago.");
  });

  test("a made-up catalog is always well", async () => {
    const { run, pass, now } = await upkeepWorld(sql);
    await run();
    pass(100 * DAY);
    expect(await readProblems(sql, now())).toEqual([]);
  });
});

test("old values are thinned out to one a month, and what is current stays", async () => {
  const { run, pass, tables } = await upkeepWorld(sql);
  await run();
  const [game] = await sql<{ id: number }[]>`select id from games where igdb_id = 1`;
  await sql`
    insert into observations (game_id, source, audience, subject, measure, raw_value, scale_max, vote_count, url, observed_at, confirmed_at, ended_at, ended_reason)
    select ${game!.id}, 'igdb', 'players', '1', 'rating', 80, 100, n, 'https://example.com', day, day, day + interval '1 day', 'changed'
    from generate_series(1, 200) n cross join lateral (select '2026-01-01T00:00:00Z'::timestamptz + n * interval '1 day' as day) d`;
  pass(7 * DAY);
  tables.table("games").get(1)!.rating = 90;
  await run();
  const months = await sql`
    select to_char(ended_at, 'YYYY-MM') as month, count(*)::int as values from observations
    where game_id = ${game!.id} and audience = 'players' and source = 'igdb' and ended_at is not null group by 1 order by 1`;
  // Everything of the last 90 days would stay. All of these are older, and the last one ended just now.
  expect(months.map(({ values }) => values as number)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
  expect(await sql`select raw_value from observations where game_id = ${game!.id} and audience = 'players' and source = 'igdb' and ended_at is null`).toEqual([{ raw_value: 90 }]);
});

describe("the places for backups", () => {
  const nameOf = async () => (await sql<[{ name: string }]>`select current_database() as name`)[0].name;
  /** Something that only a backup could bring back. */
  const decide = () => sql`update external_ids set decision = 'rejected', decided_by = 'person', decided_at = now(), reason = 'Another game' where external_id = ${madeUpAppId(9)}`;

  test("a folder for each database, and nothing in it while there is nothing to keep", async () => {
    const { run, backups } = await upkeepWorld(sql);
    await run();
    expect(await readdir(join(backups, await nameOf()))).toEqual([]);
  });

  test("one disk stays healthy when only the cleanup reserve runs out of space", async () => {
    const { run, now, pass, backups, log } = await upkeepWorld(sql);
    await sql`insert into accounts(id,email,email_verified) values ('one','one@example.com',true),('two','two@example.com',true)`;
    onTestFinished(async () => { await sql`delete from accounts`; });
    const folder = join(backups, await nameOf());
    const reserve = vi.spyOn(expiry, "leaveRoom").mockRejectedValue(Object.assign(new Error("full"), { code: "ENOSPC" }));
    try {
      for (let day = 0; day < 3; day++) {
        const { steps } = await run();
        expect(steps[0]).toMatchObject({ step: "backup", state: "done", counts: { accounts: 2, disk: 1 } });
        expect((await readdir(folder)).filter((file) => file.startsWith("accounts-"))).toHaveLength(day + 1);
        expect(await asReal(() => readProblems(sql, now()))).toEqual([]);
        pass(DAY);
      }
      expect(log.join()).toContain("reserve");
      vi.doMock("../app/database.server.ts", () => ({ sql }));
      const { loader } = await import("../app/routes/health.ts");
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(now().getTime() - DAY);
      expect((await asReal(loader)).status).toBe(200);
    } finally {
      vi.useRealTimers();
      vi.doUnmock("../app/database.server.ts");
      reserve.mockRestore();
    }
    await run();
    expect(await asReal(() => readProblems(sql, now()))).toEqual([]);
    const files = (await readdir(folder)).filter((file) => file.startsWith("accounts-")).sort();
    expect(files).toHaveLength(4);
    expect((await stat(join(folder, ".account-space"))).size).toBe(2 * (await stat(join(folder, files.at(-1)!))).size);
  });

  test("a second place gets a backup of its own, and when it is gone the first one still does", async () => {
    const { run, pass, backups } = await upkeepWorld(sql);
    const [first, second] = [join(backups, "first"), join(backups, "second")];
    await mkdir(second);
    await run();
    await decide();
    pass(DAY);
    const files = async (place: string) => readdir(join(place, await nameOf()));
    const done = await run({ backups: [first, second] });
    expect(done.steps[0]).toMatchObject({ step: "backup", state: "done", counts: { decision: 1, disk: 1 } });
    expect(await files(first)).toHaveLength(1);
    expect(await files(second)).toEqual(await files(first));

    await rm(second, { recursive: true });
    pass(DAY);
    const failed = await run({ backups: [first, second] });
    expect(failed.steps[0]).toMatchObject({ step: "backup", state: "failed", error: "The second place for backups isn't there. Is its disk connected?" });
    expect(await files(first)).toHaveLength(2);
    expect(await readdir(backups)).not.toContain("second");
  });
});

test("neither the log nor the upkeep record quotes damaged account data", async () => {
  const { run, backups, log } = await upkeepWorld(sql);
  await run();
  const folder = join(backups, String(sql.options.database));
  await writeFile(join(folder, "accounts-2026-11-30T03-00-00.jsonl.gz"), gzipSync('{"is":"goodplay-accounts","format":1}\n{"verdict":PRIVATE"}\n'));
  await run({ force: ["backup"] });
  const records = await sql`select error from upkeep_steps where step = 'backup'`;
  expect(log.join()).toContain("goodplay-accounts, line 2");
  expect(log.join()).not.toContain("PRIVATE");
  expect(JSON.stringify(records)).not.toContain("PRIVATE");
});
