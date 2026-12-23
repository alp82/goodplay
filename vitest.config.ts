import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vitest/config";

/** The server for tests in compose.yaml. GitHub names its own. */
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || "postgres://goodplay:goodplay@127.0.0.1:15474/goodplay";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Set here, so that no test and no command that one starts can reach the real catalog or IGDB's pictures, whatever .env says.
    env: { DATABASE_URL: TEST_DATABASE_URL, GOODPLAY_DATABASE: "", GOODPLAY_PICTURES: join(tmpdir(), "goodplay-no-pictures"), GOODPLAY_PICTURES_FROM: "http://127.0.0.1:9" },
    globalSetup: "test/support/leftovers.ts",
    // Every file that needs a database makes its own on that server.
    maxWorkers: Math.min(6, availableParallelism()),
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
