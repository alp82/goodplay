import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { connect, type Database, dropDatabase, recreateDatabase } from "../core/db/client.ts";
import { migrate } from "../core/db/migrate.ts";
import { SITE } from "../core/db/rights.ts";
import { newName } from "./support/leftovers.ts";
import { addressOfSite } from "./support/made-up.ts";
import { TEST_SERVER } from "./support/server.ts";

/** The deployed schema omits 023. Its site role was already writing all
 * four MCP tables. Reproduce those grants independently of today's list. */
async function beforeSteam(sql: Database) {
  const folder = join(import.meta.dirname, "../core/db/migrations");
  const files = (await readdir(folder)).filter((file) => file.endsWith(".sql") && file < "025" && !file.startsWith("023")).sort();
  expect(files.slice(-2).map((name) => name.slice(0, 3))).toEqual(["022", "024"]);
  await sql.begin(async (tx) => {
    await tx`create table migrations (name text primary key, applied_at timestamptz not null default now())`;
    for (const file of files) {
      await tx.unsafe(await readFile(join(folder, file), "utf8"));
      await tx`insert into migrations (name) values (${file})`;
    }
  });
  const url = await addressOfSite(sql);
  await sql`grant select,insert,update,delete on account_batches,account_clients,account_grants,account_requests to ${sql(SITE)}`;
  return connect(url, { max: 1 });
}

const rights = (sql: Database) => sql`select table_name, privilege_type from information_schema.table_privileges
  where grantee = ${SITE} and table_schema = 'public' order by 1,2`;

/** Exercise the writes of the running site's account join, disconnect and
 * app consent, save and undo under the actual site login. */
async function writes(site: Database) {
  await site.begin(async (tx) => {
    await tx`insert into accounts (id,email,email_verified) values ('a','a@example.com',true),('b','b@example.com',true)`;
    await tx`insert into account_ways (id,account_id,way,their_id) values ('w','b','steam','example')`;
    await tx`insert into account_lists (account_id) values ('a'),('b')`;
    await tx`insert into account_clients (id,origin,name,redirects,method) values ('c','https://example.com','App','{}','none')`;
    await tx`insert into account_requests (cookie_hash,client,redirect,challenge,state,scopes) values ('r','c','back','proof','state','{}')`;
    await tx`delete from account_requests where cookie_hash='r'`;
    await tx`insert into account_grants (id,account_id,client,scopes,redirect,challenge,code_hash,family)
      values ('g','a','c','{list:write}','back','proof','code','family')`;
    await tx`update account_grants set access_hash='access' where id='g'`;
    await tx`insert into account_batches (grant_id,batch,digest,receipt) values ('g','batch','digest','{}')`;
    await tx`update account_batches set receipt='{"undone":true}' where grant_id='g'`;
    await tx`delete from account_grants where account_id in ('a','b')`;
    await tx`update account_ways set account_id='a' where account_id='b'`;
    await tx`update accounts set joined=joined || '{b}'::text[] where id='a'`;
    await tx`delete from accounts where id='b'`;
    await tx`delete from account_ways where way='steam' and account_id='a'`;
    await tx`delete from account_sessions where way='steam' and account_id='a'`;
    await tx`delete from account_grants where account_id='a'`;
    await tx`delete from account_clients where id='c'`;
    await tx`delete from accounts where id='a'`;
  });
}

test("025 preserves the running site's rights through an upgrade from 024 without 023", async () => {
  const name = newName();
  const sql = connect(await recreateDatabase(TEST_SERVER, name), { max: 1 });
  let site: Database | undefined;
  try {
    site = await beforeSteam(sql);
    const before = await rights(sql);
    await writes(site);
    expect(await migrate(sql)).toContain("025_steam_games.sql");
    await writes(site);
    expect((await rights(sql)).filter((row) => before.some((was) => was.table_name === row.table_name))).toEqual([...before]);
  } finally {
    await site?.end();
    await sql.end();
    await dropDatabase(TEST_SERVER, name);
  }
});
