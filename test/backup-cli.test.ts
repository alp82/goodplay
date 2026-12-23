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

/** What cli/container.ts does before it lets a new version migrate. */
function backUp(folder: string): Promise<{ code: number; text: string }> {
  return new Promise((resolve) => {
    const env = { ...process.env, GOODPLAY_DATABASE: sql.options.database!, GOODPLAY_BACKUPS: folder, GOODPLAY_BACKUPS_COPY: "" };
    execFile(process.execPath, ["cli/upkeep.ts", "backup"], { env }, (error, out, problems) => resolve({ code: Number(error?.code ?? 0), text: out + problems }));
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
