import { tmpdir } from "node:os";
import { join } from "node:path";

/** The server for tests in compose.yaml. GitHub names its own. */
export const TEST_SERVER = process.env.TEST_DATABASE_URL || "postgres://goodplay:goodplay@127.0.0.1:15474/goodplay";

/** Settings with which nothing asks IGDB for a picture. Nobody listens at that port, so the folder stays empty. */
export const NO_PICTURES = { GOODPLAY_PICTURES: join(tmpdir(), "goodplay-no-pictures"), GOODPLAY_PICTURES_FROM: "http://127.0.0.1:9" };
