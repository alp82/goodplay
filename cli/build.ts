import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { buildsFolder, currentVersion, forgetOld, newVersion, partOf, switchTo, versionBefore } from "../core/builds.ts";
import { type Language, LANGUAGES } from "../core/language.ts";

const usage = `Use:
  npm run build            Builds the site beside the version that runs, and makes it the current one
  npm run build -- back    Makes the version before it the current one again`;

/** The commit, so that a log says what was running. */
function commit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

/** Moves generated .map files out of the public client folder so visitors never fetch them, while keeping them ready for GlitchTip upload. */
function stashMaps(from: string, to: string): void {
  if (!existsSync(from)) return;
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) stashMaps(source, target);
    else if (entry.name.endsWith(".map")) {
      mkdirSync(to, { recursive: true });
      renameSync(source, target);
    }
  }
}

/** Whether it worked. Each language is a build of its own. */
const buildOne = (into: string, language: Language, release: string | null) => new Promise<boolean>((done) => {
  const folder = partOf(into, language);
  spawn("node_modules/.bin/react-router", ["build"], {
    stdio: "inherit", env: { ...process.env, NODE_ENV: "production", GOODPLAY_LANGUAGE: language, GOODPLAY_BUILD: relative("", folder), ...(release && { GOODPLAY_RELEASE: release }) },
  }).once("exit", (code) => {
    const ok = code === 0 && existsSync(join(folder, "server/index.js"));
    if (ok) stashMaps(join(folder, "client"), join(into, "sourcemaps", language));
    done(ok);
  }).once("error", () => done(false));
});

async function build(folder: string): Promise<void> {
  const sha = commit();
  const version = newVersion(new Date(), sha);
  const into = join(folder, version);
  mkdirSync(folder, { recursive: true });
  let isDone = true;
  // One after the other: the first empties the folder in which the second one goes.
  for (const language of LANGUAGES) isDone &&= await buildOne(into, language, sha);
  if (!isDone) {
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
else await build(buildsFolder());
if (!currentVersion(buildsFolder())) process.exit(1);
