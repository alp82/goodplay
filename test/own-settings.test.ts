import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, onTestFinished, test } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const at = (file: string) => JSON.stringify(pathToFileURL(join(ROOT, file)).href);
const KEYS = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "IGDB_CLIENT_ID", "IGDB_CLIENT_SECRET", "SMTP_URL", "GOODPLAY_SECRET", "ONLY_HERE"];

/** Which settings are in reach of a program that a test starts, and of what the pages are read with, on a computer where all of these are somebody's own. */
async function inReach(config: string, settings: string): Promise<Record<string, string>> {
  const folder = await mkdtemp(join(tmpdir(), "goodplay-own-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  const key = join(folder, "key");
  await writeFile(key, "own-from-file");
  await writeFile(join(folder, ".env"), KEYS.map((name) => `${name}=own\n${name}_FILE=${key}\n`).join(""));
  await writeFile(join(folder, ".env.local"), "ONLY_LOCAL=own\n");
  const read = `
    const { default: config } = await import(${at(config)});
    ${settings}
    const { loadEnv: vite } = await import(${JSON.stringify(import.meta.resolve("vite"))});
    const { loadEnv, readSecret, hasSecret } = await import(${at("core/config.ts")});
    const pages = vite("development", ".", "");
    loadEnv();
    const names = ${JSON.stringify([...KEYS, "ONLY_LOCAL"])};
    console.log(JSON.stringify(Object.fromEntries(names.flatMap((name) => [[name, hasSecret(name) ? readSecret(name) : ""], ["pages " + name, pages[name] || pages[name + "_FILE"] || ""]]))));`;
  // The shell has some of its own as well.
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, GOOGLE_CLIENT_ID: "own", GOODPLAY_SECRETS: folder };
  const { stdout } = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", read], { cwd: folder, env });
  return JSON.parse(stdout.trim().split("\n").at(-1)!) as Record<string, string>;
}

test.each([
  ["vitest.config.ts", "Object.assign(process.env, config.test.env);"],
  ["playwright.config.ts", ""],
])("no key that somebody has on their computer reaches a test of %s", async (config, settings) => {
  const found = await inReach(config, settings);
  expect(Object.keys(found)).toHaveLength(2 * (KEYS.length + 1));
  expect(Object.entries(found).filter(([, value]) => value.includes("own"))).toEqual([]);
  expect(found).toMatchObject({ GOOGLE_CLIENT_ID: "made-up", DISCORD_CLIENT_SECRET: "made-up", SMTP_URL: "smtp://127.0.0.1:9", IGDB_CLIENT_ID: "", IGDB_CLIENT_SECRET: "" });
});

test("and none is in reach here", () => {
  expect(process.env).toMatchObject({ GOOGLE_CLIENT_ID: "made-up", GOOGLE_CLIENT_ID_FILE: "", DISCORD_CLIENT_SECRET: "made-up", DISCORD_CLIENT_SECRET_FILE: "", IGDB_CLIENT_ID: "", IGDB_CLIENT_ID_FILE: "", GOODPLAY_SECRETS: "" });
});
