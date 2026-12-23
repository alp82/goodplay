/** The server for tests in compose.yaml. GitHub names its own. */
export const TEST_SERVER = process.env.TEST_DATABASE_URL || "postgres://goodplay:goodplay@127.0.0.1:15474/goodplay";
