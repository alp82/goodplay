import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";
import { TEST_SERVER } from "./test/support/server.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Set here, so that no test and no command that one starts can reach the real catalog, whatever .env says.
    env: { DATABASE_URL: TEST_SERVER, GOODPLAY_DATABASE: "" },
    globalSetup: "test/support/leftovers.ts",
    // Every file that needs a database makes its own on that server.
    maxWorkers: Math.min(6, availableParallelism()),
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
