import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { scaffold } from "../scaffold/scaffold.ts";
import { readFlags, wholeNumber } from "./run.ts";

const usage = `Makes the files that are always the same, with their test. All of them or none.

  npm run new -- page <name> [--title="Coming soon"]      A page with a wall of covers
  npm run new -- source <name> [--title="GOG"]            A source that is asked about one game after another
  npm run new -- command <name>                           A command
  npm run new -- migration <name>                         A table

  --dry          Only says what it would do
  --number=12    For a migration whose number was agreed on. Otherwise it takes the next one that no branch has.`;

const flags = readFlags(["title", "dry", "number"]);
const [kind, name] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
if (!kind || !name) {
  console.error(usage);
  process.exit(2);
}

const MIGRATIONS = "core/db/migrations";

/** Several people build at once, so the numbers of all branches count, and not only those in this folder. */
function migrationNumbers(): number[] {
  let onBranches = "";
  try {
    onBranches = execFileSync("git", ["log", "--all", "--diff-filter=A", "--name-only", "--format=", "--", MIGRATIONS], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // Without git there are no other branches.
  }
  return [...readdirSync(MIGRATIONS), ...onBranches.split("\n").map((path) => path.split("/").at(-1)!)].flatMap((file) => /^(\d{3})_/.exec(file)?.[1] ?? []).map(Number);
}

try {
  const dry = flags.dry !== undefined;
  const { changes, next } = scaffold({ root: ".", kind, name, title: flags.title, migrations: migrationNumbers(), number: wholeNumber("number", flags.number), dry });
  console.log(dry ? "It would write:" : "Written:");
  for (const { path, isNew } of changes) console.log(`  ${isNew ? "new    " : "changed"} ${path}`);
  console.log(`\nNext:\n${[...next, 'Replace what is marked: git grep -n --untracked "SCAFFOLD:" -- app cli core test'].map((step) => `  - ${step}`).join("\n")}`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
