import { defineConfig } from "@playwright/test";

/** For test/again.test.ts: tests without a browser that all fail, so that the reporter says how to run each of them again. */
export default defineConfig({
  testDir: ".",
  reporter: "../../browser/support/reporter.ts",
  projects: [{ name: "chromium" }, { name: "firefox" }],
});
