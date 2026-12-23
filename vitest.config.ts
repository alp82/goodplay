import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";
import { TEST_SETTINGS } from "./test/support/server.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // So no test and no command that one starts reaches the real catalog or anybody outside, whatever .env says.
    env: { ...TEST_SETTINGS, GOODPLAY_DATABASE: "" },
    globalSetup: "test/support/leftovers.ts",
    // Every file that needs a database makes its own on that server.
    maxWorkers: Math.min(6, availableParallelism()),
    // A message names what was there, and not only how much of it.
    chaiConfig: { truncateThreshold: 1_000 },
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
