import { readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";

/** The server for tests in compose.yaml. GitHub names its own. */
export const TEST_SERVER = process.env.TEST_DATABASE_URL || "postgres://goodplay:goodplay@127.0.0.1:15474/goodplay";

/** Nobody listens at that port. */
const NOBODY = "127.0.0.1:9";
/** Settings with which nothing asks IGDB for a picture, so the folder stays empty. */
export const NO_PICTURES = { GOODPLAY_PICTURES: join(tmpdir(), "goodplay-no-pictures"), GOODPLAY_PICTURES_FROM: `http://${NOBODY}`, GOODPLAY_PLANET: join(tmpdir(), "goodplay-no-planet") };

/** Every way to sign in is set up, as on the public site, so that the pages show all of it. None of it works anywhere. */
const MADE_UP_ACCOUNTS = {
  GOODPLAY_SECRET: "made-up ".repeat(5), SMTP_URL: `smtp://${NOBODY}`, MAIL_FROM: "GoodPlay <hello@goodplay.example>",
  GOOGLE_CLIENT_ID: "made-up", GOOGLE_CLIENT_SECRET: "made-up", DISCORD_CLIENT_ID: "made-up", DISCORD_CLIENT_SECRET: "made-up",
};

const namesIn = (file: string) => Object.keys(parseEnv(readFileSync(file, "utf8")));

/**
 * Every setting that a computer can have of its own, as nothing. Whoever reads
 * .env, be it core/config.ts or Vite, leaves alone what is set already, also
 * when it is empty. So it has to be said here, and can't just be left out.
 */
function nothingOfOnesOwn(): Record<string, string> {
  const known = namesIn(join(import.meta.dirname, "../../.env.example")).flatMap((name) => [name, name.endsWith("_FILE") ? [] : `${name}_FILE`].flat());
  // Vite also reads .env.local and the like. What the shell has set wins over them anyway, and may be PATH.
  const here = readdirSync(".").filter((file) => /^\.env(?!\.example$)/.test(file)).flatMap(namesIn).filter((name) => process.env[name] === undefined);
  return Object.fromEntries([...known, ...here].map((name) => [name, ""]));
}

/**
 * What all tests run with, also those in the browser and every program that one
 * starts. Of the computer's own settings only TEST_DATABASE_URL counts: no key
 * for signing in, mail or a source is ever in reach.
 */
export const TEST_SETTINGS: Record<string, string> = { ...nothingOfOnesOwn(), DATABASE_URL: TEST_SERVER, ...NO_PICTURES, ...MADE_UP_ACCOUNTS };
