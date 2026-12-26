import { exec } from "node:child_process";
import { stripVTControlCharacters } from "node:util";
import { expect, test } from "vitest";

let runs = 0;
/** Runs a command as somebody does who copies it, and gives each test that failed there with what the reporter says to run it again. Many run at once, and each clears its folder when it starts. */
const failing = (command: string) => new Promise<{ name: string; again: string }[]>((resolve) => {
  exec(`${command} --config=test/support/again/playwright.config.ts --output=node_modules/.cache/again/${(runs += 1)}`, (_, out) =>
    resolve([...stripVTControlCharacters(out).matchAll(/^(\S.*)\n(?: {4}.*\n)*? {4}Again: (.*)$/gm)].map(([, name, again]) => ({ name: name!, again: again! }))));
});

test("what stands behind \"Again:\" runs the test that failed, in its browser, and no other", async () => {
  const all = await failing("npx playwright test");
  expect(all.map(({ name }) => name)).toContain("/feel/twists, with a planet on a computer (firefox)");
  expect(all).toHaveLength(14);
  expect(await Promise.all(all.map(({ again }) => failing(again)))).toEqual(all.map((one) => [one]));
}, 60_000);
