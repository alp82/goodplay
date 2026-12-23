import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { buildsFolder, currentVersion, forgetOld, newVersion, switchTo, versionBefore } from "../core/builds.ts";

const usage = `Use:
  npm run build            Builds the site beside the version that runs, and makes it the current one
  npm run build -- back    Makes the version before it the current one again`;

/** The commit, so that a log says what was running. */
function commit(): string | null {
  if (process.env.GOODPLAY_COMMIT) return process.env.GOODPLAY_COMMIT;
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function build(folder: string): void {
  const version = newVersion(new Date(), commit());
  const into = join(folder, version);
  mkdirSync(folder, { recursive: true });
  const { status } = spawnSync("node_modules/.bin/react-router", ["build"], {
    stdio: "inherit", env: { ...process.env, NODE_ENV: "production", GOODPLAY_BUILD: relative("", into) },
  });
  if (status !== 0 || !existsSync(join(into, "server/index.js"))) {
    rmSync(into, { recursive: true, force: true });
    console.error("The build failed. The version before stays the current one.");
    process.exit(1);
  }
  switchTo(folder, version);
  forgetOld(folder);
  tell(version);
}

function goBack(folder: string): void {
  const before = versionBefore(folder);
  if (!before) {
    console.error("There is no version before this one.");
    process.exit(1);
  }
  switchTo(folder, before);
  tell(before);
}

const tell = (version: string) => console.log(`${version} is the current version. A site that runs changes over to it with: systemctl --user reload goodplay-site`);

const [action, ...more] = process.argv.slice(2);
if (more.length > 0 || (action !== undefined && action !== "back")) {
  console.error(usage);
  process.exit(2);
}
if (action === "back") goBack(buildsFolder());
else build(buildsFolder());
if (!currentVersion(buildsFolder())) process.exit(1);
