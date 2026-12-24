import { execFile, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { databaseUrl } from "../core/config.ts";
import { type Kind, KINDS, scaffold } from "../scaffold/scaffold.ts";

/** What git knows or would take. A checkout can hold gigabytes beside it: pictures, builds, backups. */
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).split("\0").filter((path) => path && existsSync(path));
let root: string;
/** Every test writes into a copy of its own. */
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "goodplay-scaffold-"));
  for (const folder of new Set(files.map(dirname))) mkdirSync(join(root, folder), { recursive: true });
  for (const path of files) copyFileSync(path, join(root, path));
  symlinkSync(join(process.cwd(), "node_modules"), join(root, "node_modules"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const make = (kind: string, name: string, more: { title?: string; number?: number; alter?: string; dry?: boolean } = {}) => scaffold({ root, kind, name, migrations: [900], ...more });
const read = (path: string) => readFileSync(join(root, path), "utf8");
const tool = (name: string) => join(root, "node_modules/.bin", name);
const run = async (command: string, ...args: string[]) => {
  const env = { ...process.env, DATABASE_URL: databaseUrl(), GOODPLAY_DATABASE: "" };
  return promisify(execFile)(command, args, { cwd: root, env }).then(() => "fine", ({ stdout, stderr }: { stdout: string; stderr: string }) => stdout + stderr);
};

describe("a scaffold", () => {
  test("says what it would do and writes nothing when it runs dry", () => {
    const { changes } = make("source", "tried", { dry: true });
    expect(changes.map(({ path }) => path)).toContain("core/db/migrations/901_tried.sql");
    expect(changes.filter(({ isNew }) => isNew).some(({ path }) => existsSync(join(root, path)))).toBe(false);
    expect(read("package.json")).not.toContain("tried");
  });

  test("writes nothing at all when one of its files is there already", () => {
    const routes = read("app/routes.ts");
    expect(() => make("page", "about")).toThrow("app/routes/about.tsx is there already");
    expect(read("app/routes.ts")).toBe(routes);
    expect(() => make("command", "lint")).toThrow("npm run lint is there already");
    expect(existsSync(join(root, "cli/lint.ts"))).toBe(false);
  });

  test("refuses a name that is none, a kind it doesn't know and a number that is taken", () => {
    expect(() => make("page", "Coming Soon")).toThrow("is no name");
    expect(() => make("widget", "clock")).toThrow("These can: page, source, migration, command");
    expect(() => make("migration", "clock", { number: 900 })).toThrow("Migration 900 is there already");
  });

  test("makes a migration for a new column, with a name spelled as in the table", () => {
    const [migration] = make("migration", "play_together", { alter: "catalog", dry: true }).changes;
    expect(migration).toMatchObject({ path: "core/db/migrations/901_play_together.sql", text: expect.stringContaining("alter table catalog add column play_together") });
    expect(() => make("migration", "play_together", { alter: "catalog; drop" })).toThrow("Name the table");
  });

  // The only way to know that a template is right is to use it. A name with two words finds more mistakes than one.
  test("makes what passes lint, types and its own tests at once", { timeout: 180_000 }, async () => {
    const titles: Record<Kind, string> = { page: "What's new", source: "Joe's \"Shop\"", migration: "", command: "" };
    const written = KINDS.flatMap((kind, index) => make(kind, `made-${kind}`, { title: titles[kind], number: 901 + index }).changes);
    const tests = KINDS.filter((kind) => kind !== "migration").map((kind) => `test/made-${kind}`);
    // First and alone, because lint follows the imports into the types of the routes.
    expect(await run(tool("react-router"), "typegen")).toBe("fine");
    const results = await Promise.all([
      // Ours, because a file that it changes may have old faults.
      run(process.execPath, "verify/lint.ts", ...written.map(({ path }) => path).filter((path) => /\.tsx?$/.test(path))),
      run(tool("tsc")),
      run(tool("vitest"), "run", "--maxWorkers=1", ...tests),
    ]);
    expect(results.filter((said) => said !== "fine")).toEqual([]);
  });
});
