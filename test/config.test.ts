import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { readSecret } from "../core/config.ts";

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

test("errors name the variable, but not the value or the path", async () => {
  expect(() => readSecret("TOKEN", {})).toThrow("TOKEN is not set");
  expect(() => readSecret("TOKEN", { TOKEN_FILE: "/no/such/place" })).toThrow(/^The file that TOKEN_FILE points to can't be read\.$/);
  const empty = await secretFile(" \n");
  expect(() => readSecret("TOKEN", { TOKEN_FILE: empty })).toThrow(/^The file that TOKEN_FILE points to is empty\.$/);
});
