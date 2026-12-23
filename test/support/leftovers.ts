import { createHash, randomBytes } from "node:crypto";
import { existsSync, readlinkSync } from "node:fs";
import { hostname } from "node:os";
import type { TestProject } from "vitest/node";
import { connect } from "../../core/db/client.ts";

/** This computer, or this container on it: the number of a process means something else in another one. */
const PROCESSES = "/proc/self/ns/pid";
const HERE = createHash("sha256").update(`${hostname()} ${existsSync(PROCESSES) ? readlinkSync(PROCESSES) : ""}`).digest("hex").slice(0, 8);
/** Whoever made it, and wherever, a run that began this long ago is over. */
const LONGEST_RUN = 2 * 3600 * 1000;

/** For the database of one test file. It says when, where and by which process it was made, so that it can go when that was killed. */
export const newName = () => `goodplay_test_${Date.now().toString(36)}_${HERE}_${process.pid.toString(36)}_${randomBytes(4).toString("hex")}`;

/** Whether this is a test's database, and its run has ended without dropping it. Older names don't say which process it was. */
export function isLeftBehind(name: string): boolean {
  const [, time, where, pid] = /^goodplay_test_([0-9a-z]+)(?:_([0-9a-f]{8})_([0-9a-z]+))?_[0-9a-f]{8}$/.exec(name) ?? [];
  if (!time) return false;
  return Number.parseInt(time, 36) < Date.now() - LONGEST_RUN || (where === HERE && !isRunning(Number.parseInt(pid!, 36)));
}

function isRunning(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/** Drops what killed runs have left on the server for tests. What anybody is connected to stays. */
export async function clearLeftovers(url: string): Promise<void> {
  const sql = connect(url, { max: 1 });
  try {
    const unused = await sql<{ name: string }[]>`
      select datname as name from pg_database d where not exists (select from pg_stat_activity a where a.datid = d.oid)`;
    for (const { name } of unused.filter((one) => isLeftBehind(one.name))) {
      // Not by force, so it fails when somebody has come to look since. Another run may be clearing up as well.
      await sql`drop database if exists ${sql(name)}`.catch(() => {});
    }
  } finally {
    await sql.end();
  }
}

/** Vitest calls this once, before a run begins. Without the server, the tests that need it say so themselves. */
export default async function setup({ config }: TestProject): Promise<void> {
  if (config.env.DATABASE_URL) await clearLeftovers(config.env.DATABASE_URL).catch(() => {});
}
