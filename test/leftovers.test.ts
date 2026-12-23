import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { afterAll, expect, onTestFinished, test, vi } from "vitest";
import { databaseUrl } from "../core/config.ts";
import { connect, dropDatabase, withDatabase } from "../core/db/client.ts";
import { clearLeftovers, isLeftBehind, newName } from "./support/leftovers.ts";

const url = databaseUrl();
const sql = connect(url, { max: 1 });
afterAll(() => sql.end());
const isThere = async (name: string) => (await sql`select from pg_database where datname = ${name}`).length > 0;

/** Another run, with a database of its own. */
async function startRun() {
  const program = spawn(process.execPath, [join(import.meta.dirname, "support/made-up-run.ts"), url], { stdio: ["ignore", "pipe", "inherit"] });
  const exited = once(program, "exit");
  const [said] = (await once(program.stdout, "data")) as [Buffer];
  const name = said.toString().trim();
  const kill = async () => {
    program.kill("SIGKILL");
    await exited;
  };
  onTestFinished(async () => {
    await kill();
    await dropDatabase(url, name);
  });
  return { name, kill };
}

test("the database of a killed run goes, and the one of a running run stays", async () => {
  const [killed, running] = await Promise.all([startRun(), startRun()]);
  await killed.kill();
  expect([await isThere(killed.name), await isThere(running.name)]).toEqual([true, true]);
  await clearLeftovers(url);
  expect([await isThere(killed.name), await isThere(running.name)]).toEqual([false, true]);
});

test("a database that somebody still looks at stays until they have left", async () => {
  const { name, kill } = await startRun();
  const person = connect(withDatabase(url, name), { max: 1 });
  await person`select`;
  await kill();
  await clearLeftovers(url);
  expect(await isThere(name)).toBe(true);
  await person.end();
  await vi.waitFor(async () => {
    await clearLeftovers(url);
    expect(await isThere(name)).toBe(false);
  });
});

test("only the database of a test can go, and one from elsewhere only when it is hours old", () => {
  const others = ["goodplay", "postgres", "template1", "goodplay_demo", "goodplay_judged", "goodplay_made_up_f13751bd99fe8606", "goodplay_test_0309ef2eef2d", "my_goodplay_test_a_12345678"];
  expect(others.filter(isLeftBehind)).toEqual([]);
  const [now, before] = [Date.now(), Date.now() - 3 * 3600 * 1000].map((time) => time.toString(36));
  // No process has a number this high.
  expect(isLeftBehind(`goodplay_test_${now}_0123abcd_zzzzz_12345678`)).toBe(false);
  expect(isLeftBehind(`goodplay_test_${before}_0123abcd_zzzzz_12345678`)).toBe(true);
  // From before names said which process it was.
  expect(isLeftBehind(`goodplay_test_${now}_12345678`)).toBe(false);
  expect(isLeftBehind(`goodplay_test_${before}_12345678`)).toBe(true);
  expect(isLeftBehind(newName())).toBe(false);
});
