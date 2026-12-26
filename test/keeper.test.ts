import { getEventListeners } from "node:events";
import { afterEach, expect, test } from "vitest";
import { databaseUrl } from "../core/config.ts";
import { withDatabase } from "../core/db/client.ts";
import { LOCK } from "../core/db/locks.ts";
import { keepFresh } from "../core/upkeep/index.ts";
import { testDatabase } from "./support/database.ts";

const sql = await testDatabase();
const [{ name }] = await sql<[{ name: string }]>`select current_database() as name`;
const url = withDatabase(databaseUrl(), name);

/** What all versions do, in the order in which they do it. */
let done: string[] = [];
let leave: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  await Promise.all(leave.map((one) => one()));
  leave = [];
  done = [];
});

/** Starts a version, as a server does with a container. */
function start(version: string, { hasBackup = true, migrates = true } = {}) {
  const stop = new AbortController();
  const end = keepFresh({
    url, signal: stop.signal, log: () => {},
    upkeep: async (signal) => {
      done.push(`${version} works`);
      // As a long step does: it ends when it is told to, a moment later.
      if (!signal.aborted) await new Promise((resolve) => signal.addEventListener("abort", resolve));
      await new Promise((resolve) => setTimeout(resolve, 50));
      done.push(`${version} stops`);
    },
    backUp: async () => {
      done.push(`${version} makes a backup`);
      return hasBackup;
    },
    begin: async (isBackedUp) => {
      done.push(`${version} migrates${isBackedUp ? " after a backup" : ""}`);
      if (!migrates) throw new Error("This migration doesn't work");
    },
    ready: () => done.push(`${version} is ready`),
  }).then(() => "left", (error: Error) => error.message);
  const ended = async () => (stop.abort(), end);
  leave.push(ended);
  return { end, leave: ended, signal: stop.signal };
}
const SOON = { timeout: 10_000, interval: 50 };

const FIRST = ["1 migrates", "1 is ready", "1 works"];
const HANDS_OVER = ["1 stops", "1 makes a backup"];

test("a new version waits until the one before has stopped its work and made a backup", async () => {
  const first = start("1");
  await expect.poll(() => done, SOON).toEqual([...FIRST]);
  start("2");
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "2 migrates after a backup", "2 is ready", "2 works"]);
  expect(await first.leave()).toBe("left");
});

test("when the new version fails, the one before goes on", async () => {
  start("1");
  await expect.poll(() => done, SOON).toEqual([...FIRST]);
  const second = start("2", { migrates: false });
  expect(await second.end).toBe("This migration doesn't work");
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "2 migrates after a backup", ...FIRST]);
});

test("when the new version is taken away, the one before goes on", async () => {
  start("1");
  await expect.poll(() => done, SOON).toEqual([...FIRST]);
  const second = start("2");
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "2 migrates after a backup", "2 is ready", "2 works"]);
  await second.leave();
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "2 migrates after a backup", "2 is ready", "2 works", "2 stops", ...FIRST]);
});

test("without a backup the new version isn't let in, and the one before goes on", async () => {
  start("1", { hasBackup: false });
  await expect.poll(() => done, SOON).toEqual([...FIRST]);
  start("2");
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "1 works"]);
  // Longer than it takes to look again.
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "1 works"]);
});

test("a container that nobody took away keeps no version out, and nobody takes its backup for theirs", async () => {
  // It has let somebody in once, and still holds everything that it held then.
  const stuck = await sql.reserve();
  await stuck`select pg_advisory_lock(${LOCK.handedOver}), pg_advisory_lock(${LOCK.handedOver}, 1)`;
  const first = start("1");
  await expect.poll(() => done, SOON).toEqual(FIRST);
  start("2");
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "2 migrates after a backup", "2 is ready", "2 works"]);
  await first.leave();
  stuck.release();
});

test("whoever loses the database looks at it anew, and still lets the next version in", async () => {
  start("1");
  await expect.poll(() => done, SOON).toEqual([...FIRST]);
  await sql`select pg_terminate_backend(pid) from pg_locks where locktype = 'advisory' and objid = ${LOCK.keeper} and granted
    and database = (select oid from pg_database where datname = current_database())`;
  await expect.poll(() => done, SOON).toEqual([...FIRST, "1 stops", ...FIRST]);
  start("2");
  await expect.poll(() => done, SOON).toEqual([...FIRST, "1 stops", ...FIRST, ...HANDS_OVER, "2 migrates after a backup", "2 is ready", "2 works"]);
});

test("waiting for another version leaves no listeners behind", async () => {
  const first = start("1");
  await expect.poll(() => done, SOON).toEqual(FIRST);
  // A handover takes at least one poll, and the same keeper then waits again.
  const second = start("2");
  await expect.poll(() => done, SOON).toContain("2 works");
  await second.leave();
  await expect.poll(() => done, SOON).toEqual([...FIRST, ...HANDS_OVER, "2 migrates after a backup", "2 is ready", "2 works", "2 stops", ...FIRST]);
  expect(getEventListeners(first.signal, "abort").length).toBeLessThanOrEqual(1);
  await first.leave();
  expect(getEventListeners(first.signal, "abort")).toEqual([]);
});
