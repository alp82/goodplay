import type { Names } from "./names.ts";
import { type Plan, ScaffoldError } from "./plan.ts";

/** Makes `npm run <name>` known. Two scripts of one name would be valid JSON, and the first of them would be gone. */
export function addScript(plan: Plan, { kebab }: Names): void {
  const { scripts } = JSON.parse(plan.read("package.json")) as { scripts: Record<string, string> };
  if (Object.hasOwn(scripts, kebab)) throw new ScaffoldError(`npm run ${kebab} is there already.`);
  plan.above("package.json", '    "lint": ', `    "${kebab}": "node cli/${kebab}.ts",`);
}

export function addCommand(plan: Plan, names: Names): string[] {
  const { kebab, pascal } = names;
  addScript(plan, names);
  plan.create(`cli/${kebab}.ts`, `import { run${pascal} } from "../core/${kebab}.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

const flags = readFlags(["limit"]);
const limit = wholeNumber("limit", flags.limit);

await run(async ({ sql, signal, log }) => {
  const { games } = await run${pascal}({ sql, signal, ...(limit === undefined ? {} : { limit }) });
  log(\`\${games.toLocaleString("en")} games.\`);
});
`);
  plan.create(`core/${kebab}.ts`, `import type { Database } from "./db/client.ts";

export interface ${pascal}Options {
  sql: Database;
  /** Games in this run at most. */
  limit?: number;
  /** Stops at the next safe point. The next run goes on from there. */
  signal?: AbortSignal;
}

// SCAFFOLD: the work itself, and one sentence about what it does and when somebody runs it.
export async function run${pascal}({ sql, limit = Infinity, signal }: ${pascal}Options): Promise<{ games: number }> {
  if (signal?.aborted) return { games: 0 };
  const [row] = await sql<{ games: number }[]>\`select count(*)::int as games from catalog\`;
  return { games: Math.min(row?.games ?? 0, limit) };
}
`);
  plan.create(`test/${kebab}.test.ts`, `import { beforeAll, expect, test } from "vitest";
import { run${pascal} } from "../core/${kebab}.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
beforeAll(() => importMadeUpCatalog(sql));

// SCAFFOLD: what the command promises.
test("does no more than it was asked to", async () => {
  expect((await run${pascal}({ sql })).games).toBeGreaterThan(3);
  expect(await run${pascal}({ sql, limit: 3 })).toEqual({ games: 3 });
});

test("stops when it is told to", async () => {
  expect(await run${pascal}({ sql, signal: AbortSignal.abort() })).toEqual({ games: 0 });
});
`);
  return [
    `Try it: GOODPLAY_DATABASE=goodplay_demo npm run ${kebab}`,
    "Add it to the table of commands in README.md.",
    "Go on with docs/recipes/table-and-command.md.",
  ];
}
