import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Set here, so that no test and no command that one starts can reach the real catalog, whatever .env says.
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL || "postgres://goodplay:goodplay@127.0.0.1:15473/postgres", GOODPLAY_DATABASE: "" },
    // Every file that needs a database makes its own, so few files at once are enough.
    maxWorkers: 3,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
