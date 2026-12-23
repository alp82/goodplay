import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";
import { NO_PICTURES, TEST_SERVER } from "./test/support/server.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Set here, so that no test and no command that one starts can reach the real catalog or IGDB's pictures, whatever .env says.
    env: { DATABASE_URL: TEST_SERVER, GOODPLAY_DATABASE: "", ...NO_PICTURES },
    globalSetup: "test/support/leftovers.ts",
    // Every file that needs a database makes its own on that server.
    maxWorkers: Math.min(6, availableParallelism()),
    // A message names what was there, and not only how much of it.
    chaiConfig: { truncateThreshold: 1_000 },
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
