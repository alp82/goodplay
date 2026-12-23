import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "..");
/** What a run leaves behind: reports and a build of its own, so that a site served from build/ goes on undisturbed. */
export const SCRATCH = join(ROOT, "node_modules/.cache/verify");

export const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");
export const exists = (file: string): boolean => existsSync(join(ROOT, file));

/** What git says, or null when it can't. */
export function git(...args: string[]): string | null {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

const list = (text: string | null): string[] => (text ?? "").split("\0").filter(Boolean);

let known: string[] | undefined;
/** Every file that git knows or would take, so nothing ignored such as .env. */
export function allFiles(): string[] {
  known ??= [...new Set(list(git("ls-files", "-z", "--cached", "--others", "--exclude-standard")))].filter(exists).toSorted();
  return known;
}

/** Text files only: what a person or a program could have written into. */
export const textFiles = (): string[] => allFiles().filter((file) => !/\.(webp|png|jpe?g|gif|woff2?|ico)$/.test(file));

/**
 * The commit to compare with: the one where this branch left main. On main
 * itself it is what was pushed last, so a run before a push looks at what is
 * about to be pushed.
 */
export function baseOf(asked: string | undefined): string {
  if (asked !== undefined) {
    const commit = git("rev-parse", "--verify", "--quiet", `${asked}^{commit}`);
    // After a push of a new branch, GitHub names a commit that doesn't exist.
    if (commit) return commit;
  }
  const isMain = git("rev-parse", "--abbrev-ref", "HEAD") === "main";
  for (const main of isMain ? ["origin/main"] : ["main", "origin/main"]) {
    const base = git("merge-base", main, "HEAD");
    if (base) return base;
  }
  return git("rev-parse", "HEAD")!;
}

/** What differs from that commit: committed, staged, only on disk, and new. */
export function changedSince(base: string): string[] {
  const files = [...list(git("diff", "-z", "--name-only", "--no-renames", base)), ...list(git("ls-files", "-z", "--others", "--exclude-standard"))];
  return [...new Set(files)].toSorted();
}
