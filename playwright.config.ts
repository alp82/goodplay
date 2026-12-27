import { randomBytes } from "node:crypto";
import { availableParallelism } from "node:os";
import { defineConfig } from "@playwright/test";
import { TEST_SETTINGS } from "./test/support/server.ts";
import { WEBKIT } from "./test/browser/support/webkit.ts";

// The browser tests. docs/verify.md says what they look at, and `npm run verify` runs those that a change can have broken.

// The site and the workers get them from here, whatever .env says.
Object.assign(process.env, TEST_SETTINGS);

/** Set once by the run and handed on to its workers, so that two runs never write into the same folder. */
const run = (process.env.GOODPLAY_RUN ??= `run-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`);
/** Many more than cores for one place of the queue only make each test slower. */
const WORKERS = Math.min(8, availableParallelism());

/**
 * GitHub's computers have four cores and no graphics card. Chromium's own way to
 * draw without one keeps all of them busy with a planet, and Mesa's needs a
 * quarter of the time. That one needs a screen: `xvfb-run` makes one up.
 */
const DRAWN_BY_MESA = ["--use-angle=gl", "--ignore-gpu-blocklist"];

/**
 * Firefox asks a small program about the graphics card when it starts. Where
 * that doesn't answer in time, it has no WebGL 2 for as long as it runs. This
 * only skips that question. A test that wants none sets `webgl.disabled`, which
 * Firefox asks first, and has these settings in place of ours.
 *
 * Without an answer, or where there is no EGL, it takes an older way to the
 * driver, GLX. Without a window that one now and then refuses a planet that
 * follows another one: 11 of 2035 on GitHub, and none of 4227 with EGL. So the
 * setting asks for EGL, and `verify.yml` installs it.
 */
const DRAWS_ANYWAY = { firefoxUserPrefs: { "webgl.force-enabled": true }, env: { ...process.env, MOZ_WEBGL_FORCE_EGL: "1" } as Record<string, string> };

/** What all three browsers look at. German words fill their places to the last pixel, and each browser sets type a little differently. */
const IN_ALL = ["journeys/**/*.spec.ts", "german.spec.ts"];

export default defineConfig({
  testDir: "test/browser",
  outputDir: `node_modules/.cache/pages/${run}`,
  globalSetup: "./test/browser/support/start.ts",
  reporter: "./test/browser/support/reporter.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // Only for whom the network changed: isWorthIt in test.ts ends all other tries at once.
  retries: 3,
  workers: WORKERS,
  // For pages that hang. A test takes seconds, and ten times as long where the whole computer is busy.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // More say the same again, and each of them waits.
  maxFailures: 20,
  use: { screenshot: "only-on-failure", locale: "en-US", timezoneId: "UTC" },
  projects: [
    { name: "chromium", use: { browserName: "chromium", launchOptions: { args: process.env.CI ? DRAWN_BY_MESA : [] } } },
    { name: "firefox", use: { browserName: "firefox", launchOptions: DRAWS_ANYWAY }, testMatch: IN_ALL },
    { name: "webkit", use: { browserName: "webkit", launchOptions: WEBKIT }, testMatch: IN_ALL },
  ],
});
