import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type LaunchOptions, webkit } from "@playwright/test";

// WebKit comes from Playwright ready for Ubuntu, and another Linux may lack a library of it. That is no fault of a page.

/** What is missing can lie here. docs/verify.md says how. */
const FOLDER = join(homedir(), ".cache/goodplay/webkit-libs");
const LIBRARIES = existsSync(FOLDER) ? readdirSync(FOLDER).map((name) => join(FOLDER, name)) : [];
// Playwright looks for them only where the system has them.
if (LIBRARIES.length > 0) process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "1";

/** Each library is named, because WebKit itself sets the folders that it looks into. */
export const WEBKIT: LaunchOptions = LIBRARIES.length > 0 ? { env: { ...process.env, LD_PRELOAD: LIBRARIES.join(":") } } : {};

/** What WebKit lacks on this computer, or null. GitHub always has what it needs. */
export async function whyNoWebKit(): Promise<string | null> {
  if (process.env.CI) return null;
  try {
    await (await webkit.launch(WEBKIT)).close();
    return null;
  } catch (error) {
    const { message } = error as Error;
    return /lib[\w+-]+\.so[\w.]*/.exec(message)?.[0] ?? message.split("\n")[0]!;
  }
}
