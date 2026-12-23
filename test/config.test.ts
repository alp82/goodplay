import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { databaseUrl, hasSecret, readSecret } from "../core/config.ts";

async function secretFile(content: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "goodplay-"));
  onTestFinished(() => rm(directory, { recursive: true }));
  const path = join(directory, "secret");
  await writeFile(path, content);
  return path;
}

test("a secret comes from its variable, or from a file with one value", async () => {
  expect(readSecret("TOKEN", { TOKEN: "direct" })).toBe("direct");
  expect(readSecret("TOKEN", { TOKEN: "", TOKEN_FILE: await secretFile("from-file\n") })).toBe("from-file");
});

test("on a server one folder holds the secrets, each in a file of its name", async () => {
  const GOODPLAY_SECRETS = dirname(await secretFile("from-folder\n"));
  expect(readSecret("SECRET", { GOODPLAY_SECRETS })).toBe("from-folder");
  expect(readSecret("SECRET", { GOODPLAY_SECRETS, SECRET: "direct" })).toBe("direct");
  expect(hasSecret("SECRET", { GOODPLAY_SECRETS })).toBe(true);
  expect(hasSecret("TOKEN", { GOODPLAY_SECRETS })).toBe(false);
  expect(() => readSecret("TOKEN", { GOODPLAY_SECRETS })).toThrow("TOKEN is not set");
});

test("errors name the variable, but not the value or the path", async () => {
  expect(() => readSecret("TOKEN", {})).toThrow("TOKEN is not set");
  expect(() => readSecret("TOKEN", { TOKEN_FILE: "/no/such/place" })).toThrow(/^The file that TOKEN_FILE points to can't be read\.$/);
  const empty = await secretFile(" \n");
  expect(() => readSecret("TOKEN", { TOKEN_FILE: empty })).toThrow(/^The file that TOKEN_FILE points to is empty\.$/);
});

test("a database is named and never guessed, so a second checkout can't end up at the real one", () => {
  expect(() => databaseUrl({})).toThrow("No database is named. Copy .env.example to .env");
  expect(() => databaseUrl({ DATABASE_URL: "", GOODPLAY_DATABASE: "" })).toThrow("No database is named");
  expect(databaseUrl({ GOODPLAY_DATABASE: "goodplay_demo" })).toMatch(/@127\.0\.0\.1:15473\/goodplay_demo$/);
  expect(databaseUrl({ DATABASE_URL: "postgres://db:5432/one" })).toBe("postgres://db:5432/one");
  expect(databaseUrl({ DATABASE_URL: "postgres://db:5432/one", GOODPLAY_DATABASE: "two" })).toBe("postgres://db:5432/two");
});
