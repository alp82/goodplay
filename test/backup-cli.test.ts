import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { LOCK, withLock } from "../core/db/locks.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
await importMadeUpCatalog(sql);

/** With "--for-next-version" it is what cli/container.ts does before it lets a new version migrate. */
function backUp(folder: string, ...more: string[]): Promise<{ code: number; text: string }> {
  return new Promise((resolve) => {
    const env = { ...process.env, GOODPLAY_DATABASE: sql.options.database!, GOODPLAY_BACKUPS: folder, GOODPLAY_BACKUPS_COPY: "" };
    execFile(process.execPath, ["cli/upkeep.ts", "backup", ...more], { env }, (error, out, problems) => resolve({ code: Number(error?.code ?? 0), text: out + problems }));
  });
}

test("a backup is made at once, and one that couldn't be made says so", async () => {
  const folder = await mkdtemp(join(tmpdir(), "goodplay-backups-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  await sql`insert into accounts (id, email, email_verified) values ('anna', 'anna@example.com', true)`;
  const busy = await withLock(sql, LOCK.upkeep, "Another one", () => backUp(folder));
  expect(busy.code).toBe(1);
  expect(busy.text).toContain("Try again when it is done.");
  expect(await readdir(folder)).toEqual([]);
  expect(await backUp(folder)).toMatchObject({ code: 0, text: expect.stringContaining("The backup is made.") });
  const files = await readdir(folder, { recursive: true });
  expect(files.filter((file) => file.includes("accounts"))).not.toEqual([]);
}, 30_000);

test("a doubt keeps no new version out, and /health hears of it", async () => {
  const folder = await mkdtemp(join(tmpdir(), "goodplay-backups-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  await sql`truncate accounts cascade`;
  await sql`insert into accounts (id, email, email_verified) select 'a' || n, n || '@example.com', true from generate_series(1, 40) n`;
  await sql`insert into upkeep_runs (state, started_at, finished_at) values ('done', now(), now())`;
  expect(await backUp(folder)).toMatchObject({ code: 0 });
  await sql`delete from accounts where id > 'a33'`;
  // Two in one second would have one name.
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  expect(await backUp(folder)).toMatchObject({ code: 1, text: expect.stringContaining("The last backup of accounts has 40 lines") });
  expect(await sql`select from upkeep_steps`).toHaveLength(0);
  expect(await backUp(folder, "--for-next-version")).toMatchObject({ code: 0, text: expect.stringContaining("somebody has to look at it: The last backup of accounts") });
  expect(await sql`select step, state, error from upkeep_steps`).toMatchObject([{ step: "backup", state: "doubted", error: expect.stringContaining("The last backup of accounts") }]);
  const accounts = (await readdir(folder, { recursive: true })).filter((file) => file.includes("accounts-"));
  expect(accounts.filter((file) => file.includes("doubtful"))).toHaveLength(1);
  expect(accounts).toHaveLength(2);
}, 30_000);
