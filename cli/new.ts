import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { scaffold } from "../scaffold/scaffold.ts";
import { readFlags, wholeNumber } from "./run.ts";

const usage = `Makes the files that are always the same, with their test. All of them or none.

  npm run new -- page <name> [--title="Coming soon"]      A page with a wall of covers
  npm run new -- source <name> [--title="GOG"]            A source that is asked about one game after another
  npm run new -- command <name>                           A command
  npm run new -- migration <name>                         A table
  npm run new -- migration <name> --alter=catalog         A column in a table that is there

  --dry          Only says what it would do
  --number=12    For a migration whose number was agreed on. Otherwise it takes the next one that nobody here has.`;

const flags = readFlags(["title", "dry", "number", "alter"]);
const [kind, name] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
if (!kind || !name) {
  console.error(usage);
  process.exit(2);
}

const MIGRATIONS = "core/db/migrations";

const git = (...args: string[]): string[] => {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n");
  } catch {
    // Without git there are no other branches.
    return [];
  }
};

/** Several people build at once, so the numbers of all branches count, and what stands in other worktrees and isn't committed yet. */
function migrationNumbers(): number[] {
  const onBranches = git("log", "--all", "--diff-filter=A", "--name-only", "--format=", "--", MIGRATIONS);
  const worktrees = git("worktree", "list", "--porcelain").flatMap((line) => /^worktree (.+)/.exec(line)?.[1] ?? []);
  const folders = [".", ...worktrees].map((root) => join(root, MIGRATIONS)).filter((folder) => existsSync(folder));
  return [...folders.flatMap((folder) => readdirSync(folder)), ...onBranches].flatMap((path) => /(?:^|\/)(\d{3})_[^/]*$/.exec(path)?.[1] ?? []).map(Number);
}

try {
  const dry = flags.dry !== undefined;
  const { changes, next } = scaffold({ root: ".", kind, name, title: flags.title, alter: flags.alter, migrations: migrationNumbers(), number: wholeNumber("number", flags.number), dry });
  console.log(dry ? "It would write:" : "Written:");
  for (const { path, isNew } of changes) console.log(`  ${isNew ? "new    " : "changed"} ${path}`);
  console.log(`\nNext:\n${[...next, 'Replace what is marked: git grep -n --untracked "SCAFFOLD:" -- app cli core test'].map((step) => `  - ${step}`).join("\n")}`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
