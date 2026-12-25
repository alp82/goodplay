import { expect, onTestFinished, test } from "vitest";
import { connect, type Database } from "../core/db/client.ts";
import { migrate } from "../core/db/migrate.ts";
import { giveRights, SITE, WRITTEN_BY_SITE } from "../core/db/rights.ts";
import { addressOfSite, testDatabase } from "./support/database.ts";

const sql = await testDatabase();
const address = await addressOfSite(sql);

function site(): Database {
  const own = connect(address, { max: 1 });
  onTestFinished(() => own.end());
  return own;
}
const refused = { code: "42501" };

test("the site reads every table, and writes only what belongs to an account", async () => {
  const tables = await sql<{ name: string; read: boolean; written: boolean; emptied: boolean }[]>`
    select relname as name, has_table_privilege(${SITE}, oid, 'select') as read, has_table_privilege(${SITE}, oid, 'insert, update, delete') as written,
      has_table_privilege(${SITE}, oid, 'truncate, references, trigger, maintain') as emptied
    from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`;
  expect(tables.length).toBeGreaterThan(40);
  expect(tables.filter(({ read, emptied }) => !read || emptied)).toEqual([]);
  expect(tables.filter(({ written }) => written).map(({ name }) => name).toSorted()).toEqual(WRITTEN_BY_SITE);
  expect(tables.map(({ name }) => name).filter((name) => name.startsWith("account")).toSorted(), "A table of accounts belongs into WRITTEN_BY_SITE in core/db/rights.ts").toEqual(WRITTEN_BY_SITE);
});

test("the site can make nothing, reach no program and give itself no right", async () => {
  const own = site();
  for (const wish of [
    "create table mine (id int)", "create temp table mine (id int)", "create schema mine", "create role mine", "create database goodplay_mine", "drop table accounts", "truncate accounts",
    "copy (select 1) to program 'true'", "select pg_read_file('/etc/passwd')", "delete from games", "update catalog set name = ''", "insert into migrations (name) values ('999.sql')",
    `alter role ${SITE} superuser`, "set role goodplay",
  ]) await expect(own.unsafe(wish), wish).rejects.toMatchObject(refused);
  // Postgres only warns here, and gives nothing.
  await own.unsafe(`grant insert on games to ${SITE}`);
  await expect(own`insert into games default values`).rejects.toMatchObject(refused);
});

test("the version of the site before states has no right to them, and what it says about “want to play” still gets there", async () => {
  await sql`insert into accounts (id, email, email_verified) values ('older', 'older@example.com', true)`;
  await sql.unsafe(`revoke all on account_states from ${SITE}`);
  onTestFinished(async () => void (await giveRights(sql)));
  const own = site();
  await own`insert into account_lists (account_id) values ('older')`;
  await own`insert into account_verdicts (account_id, game_id, verdict, said_at, changed_at, revision) values ('older', 1, 'want', now(), now(), 1)`;
  expect(await sql`select game_id, state from account_states where account_id = 'older'`).toEqual([{ game_id: 1, state: "want" }]);
});

test("upkeep of the version before gives only the rights that it knows, and the site can still write states", async () => {
  await sql`insert into accounts (id, email, email_verified) values ('newer', 'newer@example.com', true)`;
  await sql`insert into account_lists (account_id) values ('newer')`;
  // As its giveRights does with a table that it doesn't know.
  await sql.unsafe(`revoke all on account_states from ${SITE}; grant select on account_states to ${SITE}`);
  onTestFinished(async () => void (await giveRights(sql)));
  const own = site();
  await own`insert into account_states (account_id, game_id, state, said_at, changed_at, revision) values ('newer', 1, 'playing', now(), now(), 1)`;
  await own`update account_states set state = 'finished' where account_id = 'newer'`;
  expect(await own`delete from account_states where account_id = 'newer' returning state`).toEqual([{ state: "finished" }]);
});

test("a migration gives the site its rights to a new table, and takes back what was too much", async () => {
  await sql`create table newcomers (id int)`;
  await sql.unsafe(`grant all on games to ${SITE}; revoke insert on accounts from ${SITE}`);
  await expect(site()`select from newcomers`).rejects.toMatchObject(refused);
  await migrate(sql);
  expect(await site()`select from newcomers`).toEqual([]);
  await expect(site()`delete from games`).rejects.toMatchObject(refused);
  expect(await site()`insert into accounts (id, email, email_verified) values ('one', 'one@example.com', true) returning id`).toEqual([{ id: "one" }]);
  expect(await giveRights(sql), "Nothing is left to do").toEqual([]);
});
