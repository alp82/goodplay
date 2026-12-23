import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, onTestFinished, test } from "vitest";
import { databaseUrl } from "../core/config.ts";
import { connect, dropDatabase, recreateDatabase } from "../core/db/client.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
/** A folder without a .env, as a second checkout of the project has it. */
const folder = await mkdtemp(join(tmpdir(), "goodplay-commands-"));
afterAll(() => rm(folder, { recursive: true }));

/** Many commands one after the other, each a program of its own. On a busy computer that takes a while. */
const LONG = 60_000;

function command(file: string, args: string[], env: NodeJS.ProcessEnv): Promise<{ code: number | null; text: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(import.meta.dirname, "../cli", file), ...args], {
      cwd: folder, env: { PATH: process.env.PATH, ...env },
    });
    let text = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (text += String(data)));
    child.on("close", (code) => resolve({ code, text }));
  });
}

test("without a setting no command guesses a database", async () => {
  for (const [file, args] of [["match.ts", ["list"]], ["migrate.ts", []], ["rebuild.ts", []], ["upkeep.ts", []], ["fingerprint.ts", ["status"]]] as const) {
    expect(await command(file, [...args], {}), `${file}`).toMatchObject({ code: 1, text: expect.stringMatching(/^No database is named\. Copy \.env\.example to \.env/) });
  }
}, LONG);

test("only a command that brings a catalog up to date migrates, and all others say what to do", async () => {
  const name = `goodplay_test_${randomBytes(6).toString("hex")}`;
  const env = { DATABASE_URL: await recreateDatabase(databaseUrl(), name) };
  const empty = connect(env.DATABASE_URL, { max: 1 });
  onTestFinished(async () => {
    await empty.end();
    await dropDatabase(databaseUrl(), name);
  });
  const others: [string, string[]][] = [
    ["match.ts", ["list"]], ["steam.ts", []], ["wikidata.ts", []], ["wikipedia.ts", []], ["rebuild.ts", []], ["fingerprint.ts", ["status"]], ["feel.ts", []], ["taste.ts", []],
    ["upkeep.ts", ["status"]], ["upkeep.ts", ["restore"]],
  ];
  for (const [file, args] of others) {
    expect(await command(file, args, env), `${file} ${args.join(" ")}`).toEqual({
      code: 1, text: expect.stringMatching(new RegExp(`^The database ${name} lacks 001_foundation\\.sql, .*\\. If it is the right one, bring it up to date with: npm run db:migrate\n$`)),
    });
  }
  expect(await empty`select from information_schema.tables where table_schema = 'public'`).toHaveLength(0);

  expect(await command("migrate.ts", [], env)).toMatchObject({ code: 0, text: expect.stringContaining("Applied migration 009_upkeep.sql") });
  expect(await command("match.ts", ["list"], env)).toMatchObject({ code: 0 });
}, LONG);

test("a rebuild that is asked to stop leaves the catalog as it was", async () => {
  await importMadeUpCatalog(sql);
  const before = await sql`select * from catalog order by game_id`;
  await sql`update games set name = name || ' II'`;
  const stop = new AbortController();
  const steps: string[] = [];
  const stopped = rebuildAll(sql, { signal: stop.signal, log: (line) => { steps.push(line); if (line.startsWith("catalog")) stop.abort(); } });
  await expect(stopped).rejects.toMatchObject({ name: "AbortError" });
  expect(steps.at(-1)).toMatch(/^catalog/);
  expect(await sql`select * from catalog order by game_id`).toEqual(before);
});
