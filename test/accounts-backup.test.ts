import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { backupName, dropOldBackups, restoreAccounts, writeAccounts } from "../core/accounts/backup.ts";
import { readList, syncList } from "../core/accounts/list.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
const folder = mkdtempSync(join(tmpdir(), "goodplay-backup-"));
afterAll(() => rmSync(folder, { recursive: true }));
let [celeste, hades] = [0, 0];

beforeAll(async () => {
  await loadMadeUpCatalog(sql);
  [celeste, hades] = (await sql<{ id: number }[]>`select id from games order by id limit 2`).map(({ id }) => id) as [number, number];
  await sql`insert into accounts (id, email, email_verified) values ('one', 'one@example.com', true), ('two', 'x@no-address.invalid', true)`;
  await sql`insert into account_ways (id, account_id, way, their_id, password) values ('w1', 'one', 'credential', 'one', 'a hash'), ('w2', 'two', 'steam', '76561198000000001', null)`;
  await sql`insert into account_sessions (id, account_id, token, way, expires_at) values ('s', 'one', 'a-session-token', 'mail', now() + interval '1 day')`;
  await sql`insert into account_proofs (id, identifier, value, expires_at) values ('p', 'a-hash', 'a-proof', now() + interval '1 day')`;
  await sql`insert into account_clients (id, origin, name, redirects, method) values ('app', 'https://example.com', 'Journal', '{}', 'none')`;
  await sql`insert into account_grants (id, client, account_id, scopes, redirect, challenge, code_hash, family)
    values ('app-grant', 'app', 'one', '{list:write}', 'https://example.com', 'challenge', 'a-code', 'a-family')`;
  await sql`insert into account_batches (grant_id, batch, digest, receipt) values ('app-grant', 'a-batch', 'a-digest', '{"previous":[]}')`;
  const at = Date.now() - 1000;
  await syncList(sql, "one", {
    account: "one", since: 0, now: Date.now(), steam: { revision: 0, games: [[celeste, 300, 123]] },
    changes: { forget: null, states: [{ id: celeste, state: "playing", at, changed: at, base: 0 }], games: [{ id: celeste, verdict: "loved", at, changed: at, base: 0 }, { id: hades, verdict: "no", at: at + 1, changed: at + 1, base: 0 }], traits: [{ trait: "weather.storm", leaning: "for", changed: at, base: 0 }] },
  });
}, 60_000);

const everything = async () => {
  const [row] = await sql<[{ all: unknown }]>`
    select jsonb_build_object('accounts', (select jsonb_agg(a - 'updated_at' order by a->>'id') from (select to_jsonb(accounts) as a from accounts) x),
      'ways', (select jsonb_agg(w - 'updated_at' order by w->>'id') from (select to_jsonb(account_ways) as w from account_ways) x),
      'games', (select jsonb_agg(v order by v->>'game_id') from (select to_jsonb(account_verdicts) as v from account_verdicts) x),
      'states', (select jsonb_agg(s order by s->>'game_id') from (select to_jsonb(account_states) as s from account_states) x),
      'traits', (select jsonb_agg(t) from (select to_jsonb(account_leanings) as t from account_leanings) x)) as all`;
  return row.all;
};

describe("a backup of the accounts", () => {
  const path = join(folder, "all.jsonl.gz");

  test("brings everybody back with their ways and their list, also into a catalog with other numbers", async () => {
    const before = await everything();
    expect(await writeAccounts(sql, path)).toEqual({ accounts: 2 });
    const list = await readList(sql, "one");
    await sql`delete from accounts`;
    expect(await restoreAccounts(sql, path)).toEqual({ accounts: 2, alreadyThere: 0, missing: 0 });
    expect(await everything()).toEqual(before);
    expect(await sql`select from account_grants`).toHaveLength(0);
    expect(await sql`select from account_batches`).toHaveLength(0);
    expect(await readList(sql, "one")).toEqual(list);

    // The same games under each other's numbers, as in a catalog that was built from nothing.
    await sql`delete from accounts`;
    const numbers = await sql<{ id: number; igdb: number }[]>`select id, igdb_id as igdb from games where id in (${celeste}, ${hades}) order by id`;
    const swap = async (one: number, other: number) => {
      await sql`update games set igdb_id = -1 where id = ${celeste}`;
      await sql`update games set igdb_id = ${one} where id = ${hades}`;
      await sql`update games set igdb_id = ${other} where id = ${celeste}`;
    };
    await swap(numbers[0]!.igdb, numbers[1]!.igdb);
    await restoreAccounts(sql, path);
    expect((await readList(sql, "one")).games.map(({ id, verdict }) => [id, verdict])).toEqual([[hades, "loved"], [celeste, "no"]]);
    expect((await sql`select steam_games from account_lists where account_id = 'one'`)[0]!.steam_games).toEqual([[hades, 300, 123]]);
    await swap(numbers[1]!.igdb, numbers[0]!.igdb);
  });

  test("from before there were states still says who wants to play what", async () => {
    await sql`delete from accounts`;
    const lines = gunzipSync(readFileSync(path)).toString().trim().split("\n");
    const older = lines.map((line) => {
      const { states: _, games, ...one } = JSON.parse(line) as { states?: unknown; games?: { verdict: string }[] };
      return JSON.stringify({ ...one, ...(games && { games: games.map((said) => ({ ...said, verdict: said.verdict === "no" ? "want" : said.verdict })) }) });
    });
    writeFileSync(join(folder, "older.gz"), gzipSync(`${older.join("\n")}\n`));
    expect(await restoreAccounts(sql, join(folder, "older.gz"))).toMatchObject({ accounts: 2, missing: 0 });
    const { games, states } = await readList(sql, "one");
    expect([games.map(({ id, verdict }) => [id, verdict]), states?.map(({ id, state }) => [id, state])]).toEqual([[[celeste, "loved"], [hades, "want"]], [[hades, "want"]]]);
  });

  test("a missing Steam game counts even with every opinion restored", async () => {
    const missing = join(folder, "missing.gz");
    const text = gunzipSync(readFileSync(path)).toString().replace(/"steam":\[\[\d+,/, '"steam":[[999999999,');
    writeFileSync(missing, gzipSync(text));
    await sql`delete from accounts`;
    expect(await restoreAccounts(sql, missing)).toMatchObject({ missing: 1 });
  });

  test("lets every device take the list again", async () => {
    await sql`delete from accounts`;
    await restoreAccounts(sql, path);
    const [{ revision }] = await sql<[{ revision: number }]>`select revision from account_lists where account_id = 'one'`;
    // A device had heard of changes that came after the backup.
    const answer = await syncList(sql, "one", { account: "one", since: 57, changes: { forget: null, states: [], games: [], traits: [] }, now: Date.now() });
    expect(answer).toMatchObject({ revision, form: expect.anything() });
    expect(revision).toBeGreaterThan(57);
  });

  test("changes nobody who is there", async () => {
    await sql`delete from account_ways where account_id = 'two'`;
    const before = await everything();
    expect(await restoreAccounts(sql, path)).toEqual({ accounts: 0, alreadyThere: 2, missing: 0 });
    expect(await everything()).toEqual(before);
  });

  test("can be read only by its owner and holds no session, link, app grant or undo receipt", () => {
    expect(statSync(path).mode & 0o077).toBe(0);
    const text = gunzipSync(readFileSync(path)).toString();
    expect(text).not.toMatch(/a-session-token|a-proof|a-hash|app-grant|a-batch|a-digest|a-family/);
  });

  test("that is damaged, or isn't one, changes nothing", async () => {
    await sql`delete from accounts`;
    const lines = gunzipSync(readFileSync(path)).toString().trim().split("\n");
    const put = (name: string, some: string[]) => (writeFileSync(join(folder, name), gzipSync(`${some.join("\n")}\n`)), join(folder, name));
    await expect(restoreAccounts(sql, put("cut.gz", lines.slice(0, -1)))).rejects.toThrow("its end is missing");
    await expect(restoreAccounts(sql, put("less.gz", [...lines.slice(0, 1), ...lines.slice(2)]))).rejects.toThrow("its end is missing");
    await expect(restoreAccounts(sql, put("other.gz", [lines[0]!.replace("accounts", "fingerprints"), ...lines.slice(1)]))).rejects.toThrow("something else");
    expect(await sql`select from accounts`).toHaveLength(0);
  });

  test("is thrown away after a month, and nothing else in the folder is", async () => {
    const now = new Date("2026-12-23T10:00:00Z");
    const kept = [backupName(now), "accounts-2026-11-23T10-00-00.jsonl.gz", "accounts-mine.jsonl.gz", "fingerprints-2025-01-01T10-00-00.jsonl.gz"];
    const old = "accounts-2026-11-22T10-00-00.jsonl.gz";
    const place = mkdtempSync(join(folder, "old-"));
    for (const name of [...kept, old]) writeFileSync(join(place, name), "");
    expect(await dropOldBackups(place, now)).toEqual([old]);
    expect(readdirSync(place).toSorted()).toEqual(kept.toSorted());
  });
});
