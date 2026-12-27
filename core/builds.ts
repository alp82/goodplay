import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { type Language, LANGUAGES, rootOf } from "./language.ts";

/** The one that runs, the one to go back to, and one more, whose pages may still be open somewhere. */
const KEPT = 3;
const CURRENT = "current";
const isVersion = (name: string) => /^\d{8}-\d{6}/.test(name);

/** Each language is a build of its own in the folder of its version: the English one as it always was, and the German one below de/. */
export const partOf = (build: string, language: Language): string => join(build, rootOf(language));

/** Each version of the site lies in a folder of its own, named after its time. Nothing changes under a site that runs. */
export const buildsFolder = (env: NodeJS.ProcessEnv = process.env): string => resolve(env.GOODPLAY_BUILDS || "builds");

/** "20261223-141500-655b303" */
export const newVersion = (now: Date, commit: string | null): string =>
  [now.toISOString().replace(/[-:]|\..*/g, "").replace("T", "-"), ...(commit ? [commit] : [])].join("-");

/** The newest first. */
export const versions = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder).filter(isVersion).toSorted().toReversed() : []);

/** The version to start, or null when nothing was built yet. */
export function currentVersion(folder: string): string | null {
  try {
    const name = readFileSync(join(folder, CURRENT), "utf8").trim();
    return isVersion(name) && existsSync(join(folder, name, "server/index.js")) ? name : null;
  } catch {
    return null;
  }
}

/** At once, so nobody ever finds half a version. The site takes it when it starts or is told to. */
export function switchTo(folder: string, version: string): void {
  const next = join(folder, `${CURRENT}.next`);
  writeFileSync(next, `${version}\n`);
  renameSync(next, join(folder, CURRENT));
}

/** The one that was built before the current one. */
export function versionBefore(folder: string): string | null {
  const now = currentVersion(folder);
  return now === null ? null : (versions(folder).find((version) => version < now && existsSync(join(folder, version, "server/index.js"))) ?? null);
}

/** Never the current one, also when somebody went back to an old one. */
export function forgetOld(folder: string): string[] {
  const now = currentVersion(folder);
  const old = versions(folder).filter((version) => version !== now).slice(KEPT - 1);
  for (const version of old) rmSync(join(folder, version), { recursive: true });
  return old;
}

/**
 * In a container each version comes alone. It leaves its files for the browser
 * in a folder that all versions share, so that an open page of the version
 * before still finds what it asks for. The three that began last stay there.
 * Somebody can go back to an older one, so its name doesn't say that.
 */
export function shareFiles(shared: string, build: string): void {
  const own = join(shared, basename(build));
  if (!existsSync(own)) {
    const next = join(shared, `next-${basename(build)}`);
    rmSync(next, { recursive: true, force: true });
    for (const language of LANGUAGES) {
      const files = join(partOf(build, language), "client");
      if (existsSync(files)) cpSync(files, join(partOf(next, language), "client"), { recursive: true });
    }
    renameSync(next, own);
  }
  const now = new Date();
  utimesSync(own, now, now);
  const beganAt = (version: string) => statSync(join(shared, version)).mtimeMs;
  const others = versions(shared).filter((version) => version !== basename(build)).toSorted((one, other) => beganAt(other) - beganAt(one));
  for (const version of others.slice(KEPT - 1)) rmSync(join(shared, version), { recursive: true });
}

/** What the browser may ask for: the files of this version, and of all others that are there now. */
export const clientFolders = (build: string, shared: string | null): string[] => {
  const beside = shared ?? resolve(build, "..");
  const others = versions(beside).filter((version) => version !== basename(build)).map((version) => join(beside, version));
  const all = [build, ...others].flatMap((one) => LANGUAGES.map((language) => join(partOf(one, language), "client")));
  return all.filter((folder, at) => at === 0 || existsSync(folder));
};
