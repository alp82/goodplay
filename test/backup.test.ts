import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { outdated, restoreDailyBackup, writeDailyBackup } from "../core/backup/daily.ts";
import { PARTS, TABLES } from "../core/backup/parts.ts";
import type { Database } from "../core/db/client.ts";
import { handIn } from "../core/fingerprint/hand-in.ts";
import { startList } from "../core/fingerprint/start.ts";
import { takeGames } from "../core/fingerprint/work.ts";
import { decideSteamMatch } from "../core/matching/rebuild.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { madeUpAppId } from "../made-up/catalog.ts";
import { asHandedIn, MADE_UP_DEFINITION, madeUpJudgement, madeUpList } from "../made-up/fingerprints.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
const NOW = new Date("2026-12-23T03:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const list = madeUpList();
const root = await mkdtemp(join(tmpdir(), "goodplay-backups-"));
afterAll(() => rm(root, { recursive: true }));
let folder: string;
let count = 0;

beforeAll(() => importMadeUpCatalog(sql));
beforeEach(async () => {
  await sql`truncate fingerprint_lists, fingerprint_refusals, accounts restart identity cascade`;
  await sql`update external_ids set decision = 'candidate', decided_by = null, decided_at = null where decided_by = 'person'`;
  await mkdir((folder = join(root, String((count += 1)))));
});

const idOf = async (igdbId: number, database: Database = sql) => (await database<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
async function judge(games: number): Promise<void> {
  await startList(sql, MADE_UP_DEFINITION, { games: 30, twice: 0, now: NOW });
  const work = await takeGames(sql, { writer: "anna", count: games, now: NOW });
  await handIn(sql, { writer: "anna", text: JSON.stringify(work.games.map(({ id }) => asHandedIn(id, list, madeUpJudgement(list, id, "anna")))), now: NOW });
}
async function reject(igdbId: number): Promise<void> {
  const gameId = await idOf(igdbId);
  await sql.begin((tx) => decideSteamMatch(tx, { appId: madeUpAppId(igdbId), gameId, decision: "rejected", reason: "Another game", at: NOW }));
}
async function signUp(id: string, igdbId: number): Promise<void> {
  await sql`insert into accounts (id, email, email_verified) values (${id}, ${`${id}@example.com`}, true)`;
  await sql`insert into account_lists (account_id, revision) values (${id}, 1)`;
  await sql`insert into account_verdicts (account_id, game_id, verdict, said_at, changed_at, revision) values (${id}, ${await idOf(igdbId)}, 'loved', ${NOW}, ${NOW}, 1)`;
}
const back = (options: { now?: Date; trust?: boolean } = {}) => writeDailyBackup(sql, folder, { now: NOW, ...options });

test("every table has a place in the list of what a backup, the sources and a rebuild bring back", async () => {
  const tables = (await sql<{ name: string }[]>`select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`).map(({ name }) => name);
  expect(Object.values(TABLES).flat().toSorted(), "a new table belongs into TABLES in core/backup/parts.ts, and into PARTS when nothing else could bring it back").toEqual(tables);
});

describe("which backups are kept", () => {
  const stamps = (days: number) => Array.from({ length: days }, (_, day) => new Date(NOW.getTime() - day * DAY).toISOString().slice(0, 19).replaceAll(":", "-"));
  const kept = (all: string[], keepDays?: number) => {
    const old = new Set(outdated(all, NOW, keepDays));
    return all.filter((stamp) => !old.has(stamp)).map((stamp) => stamp.slice(0, 10));
  };

  test("of two years one for each of seven days, five weeks and twelve months", () => {
    expect(kept(stamps(730))).toEqual([
      "2026-12-23", "2026-12-22", "2026-12-21", "2026-12-20", "2026-12-19", "2026-12-18", "2026-12-17", "2026-12-13", "2026-12-06",
      // The last of November is a Monday and ends no week, but its month.
      "2026-11-30", "2026-11-29", "2026-10-31", "2026-09-30", "2026-08-31", "2026-07-31", "2026-06-30", "2026-05-31", "2026-04-30",
      "2026-03-31", "2026-02-28", "2026-01-31",
    ]);
  });

  test("the last of each day, and none is lost to a long pause", () => {
    expect(kept(["2026-12-23T01-00-00", "2026-12-23T02-00-00"])).toEqual(["2026-12-23"]);
    expect(outdated(["2026-12-23T01-00-00", "2026-12-23T02-00-00"], NOW)).toEqual(["2026-12-23T01-00-00"]);
    expect(kept(["2024-05-01T00-00-00", "2023-02-01T00-00-00"])).toEqual(["2024-05-01", "2023-02-01"]);
  });

  test("what somebody can ask us to forget is gone after its days", () => {
    expect(kept(stamps(730), 30).at(-1)).toBe("2026-11-29");
  });
});

describe("a daily backup", () => {
  test("holds the answers, the decisions and the accounts, was read back, and replaces no other", async () => {
    await judge(5);
    await reject(9);
    await signUp("anna", 9);
    expect(await back()).toEqual({ list: 1, answer: 5, decision: 1, account: 1, place: 0, need: 0 });
    await back({ now: new Date(NOW.getTime() + DAY) });
    expect((await readdir(folder)).toSorted()).toEqual([
      ".account-space", "accounts-2026-12-23T03-00-00.jsonl.gz", "accounts-2026-12-24T03-00-00.jsonl.gz",
      "decisions-2026-12-23T03-00-00.jsonl.gz", "decisions-2026-12-24T03-00-00.jsonl.gz",
      "fingerprints-2026-12-23T03-00-00.jsonl.gz", "fingerprints-2026-12-24T03-00-00.jsonl.gz",
    ]);
  });

  test("notices when much is missing that nobody deletes, keeps the old files, and writes the other parts", async () => {
    await judge(12);
    await reject(9);
    await back();
    await sql`delete from fingerprint_answers where id > 6`;
    const tomorrow = new Date(NOW.getTime() + DAY);
    await expect(back({ now: tomorrow })).rejects.toThrow('The last backup of fingerprints has 12 lines of "answer", and the database only 6.');
    expect((await readdir(folder)).toSorted()).toEqual([
      "decisions-2026-12-23T03-00-00.jsonl.gz", "decisions-2026-12-24T03-00-00.jsonl.gz", "fingerprints-2026-12-23T03-00-00.jsonl.gz",
    ]);
    expect(await back({ now: new Date(tomorrow.getTime() + DAY), trust: true })).toMatchObject({ answer: 6 });
  });

  test("can keep a doubtful file for somebody to look at, and the doubt stays until a person ends it", async () => {
    await judge(12);
    await back();
    await sql`delete from fingerprint_answers where id > 6`;
    const on = (days: number) => new Date(NOW.getTime() + days * DAY);
    const all = "fingerprints-2026-12-23T03-00-00.jsonl.gz";
    await expect(writeDailyBackup(sql, folder, { now: on(1), keepsDoubtful: true })).rejects.toThrow("the database only 6.");
    expect((await readdir(folder)).toSorted()).toEqual([all, "fingerprints-2026-12-24T03-00-00.doubtful.jsonl.gz"]);
    await expect(back({ now: on(2) }), "It isn't compared with the doubtful one").rejects.toThrow("has 12 lines");
    expect(await readdir(folder)).toContain(all);
    await back({ now: on(3), trust: true });
    // By the clock of this computer, which wrote the file just now.
    await back({ now: new Date(Date.now() + 40 * DAY), trust: true });
    expect((await readdir(folder)).filter((name) => name.includes("doubtful"))).toEqual([]);
  });

  test("is no backup when it can't be read back", async () => {
    const [fingerprints] = PARTS;
    const broken = { ...fingerprints!, write: async (...args: Parameters<(typeof PARTS)[0]["write"]>) => {
      const written = await fingerprints!.write(...args);
      const file = await readFile(args[1]);
      await writeFile(args[1], file.subarray(0, file.length - 40));
      return written;
    } };
    await judge(5);
    await back();
    await expect(writeDailyBackup(sql, folder, { now: new Date(NOW.getTime() + DAY), parts: [broken] })).rejects.toThrow("can't be used as a backup");
    expect(await readdir(folder)).toEqual(["fingerprints-2026-12-23T03-00-00.jsonl.gz"]);
  });

  test("of the accounts can be read only by its owner, and is gone after a month, so whoever has deleted theirs is too", async () => {
    await signUp("anna", 9);
    await signUp("ben", 9);
    await back();
    expect((await stat(join(folder, "accounts-2026-12-23T03-00-00.jsonl.gz"))).mode & 0o077).toBe(0);
    await sql`delete from accounts where id = 'ben'`;
    await back({ now: new Date(NOW.getTime() + 31 * DAY) });
    expect((await readdir(folder)).toSorted()).toEqual([".account-space", "accounts-2027-01-23T03-00-00.jsonl.gz"]);
  });

  test("clears up what a killed run has left", async () => {
    await judge(2);
    await writeFile(join(folder, "fingerprints-2026-12-22T03-00-00.jsonl.gz.unfinished"), "half");
    await back();
    expect(await readdir(folder)).toEqual(["fingerprints-2026-12-23T03-00-00.jsonl.gz"]);
  });
});

test("a database that was lost comes back from an import, a rebuild and the backup, although its games have other numbers", async () => {
  const other = await testDatabase();
  await judge(12);
  await reject(9);
  await signUp("anna", 9);
  await rebuildAll(sql);
  await back();
  // The newest file broke on the disk, so the one before it has to do.
  await writeFile(join(folder, "fingerprints-2026-12-23T04-00-00.jsonl.gz"), "broken");

  await expect(restoreDailyBackup(other, folder, { now: NOW })).rejects.toThrow("Import first");
  await other`select setval(pg_get_serial_sequence('games', 'id'), 5000)`;
  await importMadeUpCatalog(other);
  const log: string[] = [];
  expect(await restoreDailyBackup(other, folder, { now: NOW, log: (line) => log.push(line) })).toEqual([
    { part: "fingerprints", file: "fingerprints-2026-12-23T03-00-00.jsonl.gz", added: 12, alreadyThere: 0, missing: 0 },
    { part: "decisions", file: "decisions-2026-12-23T03-00-00.jsonl.gz", added: 1, alreadyThere: 0, missing: 0 },
    { part: "accounts", file: "accounts-2026-12-23T03-00-00.jsonl.gz", added: 1, alreadyThere: 0, missing: 0 },
    { part: "planet", file: null, added: 0, alreadyThere: 0, missing: 0 },
    { part: "computer", file: null, added: 0, alreadyThere: 0, missing: 0 },
  ]);
  expect(log.join()).toContain("fingerprints-2026-12-23T04-00-00.jsonl.gz");
  await rebuildAll(other);

  const everything = (database: Database) => Promise.all([
    database`select g.igdb_id, a.writer, a.knows, a.traits, a.unknown, a.written_at from fingerprint_answers a join games g on g.id = a.game_id order by 1, 2`,
    database`select g.igdb_id, f.traits, f.state from fingerprints f join games g on g.id = f.game_id order by 1`,
    database`select g.igdb_id, e.external_id, e.decision, e.reason, e.decided_at from external_ids e join games g on g.id = e.game_id where e.decided_by = 'person'`,
    database`select g.igdb_id, a.email, v.verdict, v.said_at from account_verdicts v join accounts a on a.id = v.account_id join games g on g.id = v.game_id`,
    database`select g.igdb_id, c.name, c.combined from catalog c join games g on g.id = c.game_id order by 1`,
  ]);
  expect(await idOf(9, other)).not.toBe(await idOf(9));
  expect(await everything(other)).toEqual(await everything(sql));
  // Twice does no harm.
  expect(await restoreDailyBackup(other, folder, { now: NOW })).toMatchObject([{ added: 0, alreadyThere: 12 }, { added: 0, alreadyThere: 1 }, { added: 0, alreadyThere: 1 }, { part: "planet", added: 0 }, { part: "computer", added: 0 }]);
}, 30_000);

test("restore chooses across places by time and distinguishes absent from unreadable history", async () => {
  const second = join(folder, "second");
  const parts = PARTS.filter(({ name }) => name === "accounts");
  const now = new Date(NOW.getTime() + DAY);
  const restore = (places: string | string[]) => restoreDailyBackup(sql, places, { now, parts });
  expect(await restore(folder)).toMatchObject([{ file: null }]);
  await signUp("one", 9);
  await writeDailyBackup(sql, folder, { now: NOW, parts });
  await signUp("two", 9);
  await writeDailyBackup(sql, second, { now, parts });
  await sql`delete from accounts`;
  expect(await restore([folder, second])).toMatchObject([{ added: 2 }]);
  await writeFile(join(folder, "accounts-2026-12-23T03-00-00.jsonl.gz"), "broken");
  await expect(restore(folder)).rejects.toThrow("accounts");
  expect(await restore([folder, second])).toMatchObject([{ alreadyThere: 2 }]);
  const wrong = join(folder, "file");
  await writeFile(wrong, "");
  await expect(restore(wrong)).rejects.toThrow("ENOTDIR");
});

test("a broken predecessor is reported, and a readable one still guards against loss", async () => {
  const parts = PARTS.filter(({ name }) => name === "fingerprints");
  const warnings: string[] = [];
  const save = (day: number, trust = false) => writeDailyBackup(sql, folder, { parts, now: new Date(NOW.getTime() + day * DAY), log: (line) => warnings.push(line), trust });
  await judge(12);
  await writeFile(join(folder, "fingerprints-2026-12-22T03-00-00.jsonl.gz"), "broken");
  await save(0);
  expect(warnings.join()).toContain("2026-12-22");
  await writeFile(join(folder, "fingerprints-2026-12-24T03-00-00.jsonl.gz"), "broken");
  await sql`delete from fingerprint_answers where id > 6`;
  await expect(save(2)).rejects.toThrow("has 12 lines");
  await save(3, true);
  expect(await readdir(folder)).toContain("fingerprints-2026-12-26T03-00-00.jsonl.gz");
});

test("the last deletion leaves an empty snapshot, including after two months without sign-ups", async () => {
  const parts = PARTS.filter(({ name }) => name === "accounts");
  await signUp("last", 9);
  await writeDailyBackup(sql, folder, { now: NOW, parts });
  await sql`delete from accounts`;
  const day = (n: number) => new Date(NOW.getTime() + n * DAY);
  await expect(restoreDailyBackup(sql, folder, { now: day(31), parts })).rejects.toThrow("accounts");
  for (let i = 1; i <= 61; i++) {
    await writeDailyBackup(sql, folder, { now: day(i), parts });
    expect(await restoreDailyBackup(sql, folder, { now: day(i), parts })).toMatchObject([{ added: 0, file: expect.any(String) }]);
    expect(i < 30 || !(await readdir(folder)).includes("accounts-2026-12-23T03-00-00.jsonl.gz")).toBe(true);
  }
});

test("an expired copy loses Steam data even when the only account is live and a new backup fails", async () => {
  const parts = PARTS.filter(({ name }) => name === "accounts");
  await signUp("stays", 9);
  await sql`update account_lists set steam_games = ${sql.json([[await idOf(9), 120, 42]])}, steam_revision = 1`;
  await writeDailyBackup(sql, folder, { now: NOW, parts });
  const path = join(folder, "accounts-2026-12-23T03-00-00.jsonl.gz");
  const read = async () => gunzipSync(await readFile(path)).toString();
  expect(await read()).toContain("120,42");
  expect((await stat(join(folder, ".account-space"))).size).toBeGreaterThan(0);
  await sql`update account_lists set steam_games = '[]'`;
  const full = { ...parts[0]!, write: async () => { throw new Error("full"); } };
  await expect(writeDailyBackup(sql, folder, { now: new Date(+NOW + 30 * DAY), parts: [full] })).rejects.toThrow("full");
  expect(await read()).toContain("stays");
  expect(await read()).not.toContain("120,42");
});

test("doubt and a full disk leave a readable survivor on both disks and no deleted accounts", async () => {
  const part = PARTS.find(({ name }) => name === "accounts");
  if (!part) throw new Error("Missing accounts");
  const places = [folder, join(folder, "second")];
  const full = { ...part, write: async () => { throw Object.assign(new Error("full"), { code: "ENOSPC" }); } };
  await signUp("stays", 9);
  for (let i = 0; i < 6; i++) await signUp(`gone${i}`, 9);
  for (const place of places) {
    await writeDailyBackup(sql, place, { now: NOW, parts: [part] });
    await writeFile(join(place, "accounts-2026-12-23T03-10-00.jsonl.gz"), "damaged");
  }
  await sql`delete from accounts where id <> 'stays'`;
  const doubt = expect.stringContaining("only 1");
  for (let i = 1; i <= 61; i++) {
    const now = new Date(NOW.getTime() + i * DAY);
    await expect(writeDailyBackup(sql, folder, { now, parts: [full] })).rejects.toThrow("full");
    const save = writeDailyBackup(sql, places[1]!, { now, parts: [part], keepsDoubtful: true, log: () => {} });
    const result = await save.catch((error: Error) => error.message);
    expect(result).toEqual(i <= 28 ? doubt : { account: 1 });
    if (i !== 30 && i !== 61) continue;
    for (const place of places) {
      const files = (await readdir(place)).filter((name) => name.endsWith(".gz"));
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
        const text = gunzipSync(await readFile(join(place, file))).toString();
        expect(text).toContain("stays");
        expect(text).not.toContain("gone");
      }
    }
  }
});

test("an empty snapshot takes over even when only a review copy remains", async () => {
  const parts = PARTS.filter(({ name }) => name === "accounts");
  for (let i = 0; i < 6; i++) await signUp(`last${i}`, 9);
  await writeDailyBackup(sql, folder, { now: NOW, parts });
  await sql`delete from accounts`;
  await expect(writeDailyBackup(sql, folder, { now: new Date(NOW.getTime() + 28 * DAY), parts })).rejects.toThrow("only 0");
  const now = new Date(NOW.getTime() + 29 * DAY);
  await writeDailyBackup(sql, folder, { now, parts });
  expect(await restoreDailyBackup(sql, folder, { now, parts })).toMatchObject([{ added: 0, file: expect.any(String) }]);
});

test("a removed video stays hidden after restoring editorial decisions", async () => {
  await sql`insert into hidden_videos(video_id) values ('abcdefghijk')`;
  expect(await back()).toMatchObject({ "hidden-video": 1 });
  await sql`truncate hidden_videos`;
  await restoreDailyBackup(sql, folder, { now: NOW });
  expect(await sql`select video_id from hidden_videos`).toEqual([{ video_id: "abcdefghijk" }]);
  await sql`truncate hidden_videos`;
});
