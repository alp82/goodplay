import { addScript } from "./command.ts";
import type { Names } from "./names.ts";
import type { Plan } from "./plan.ts";
import { client, command, importer, index, items, migration } from "./source-files.ts";
import { fake, test } from "./source-tests.ts";

/** A source that is asked about one game after another, by the id that IGDB knows. */
export function addSource(plan: Plan, names: Names, number: string): string[] {
  const { kebab, snake, camel, title } = names;
  addScript(plan, names);

  const locks = [...plan.read("core/db/locks.ts").matchAll(/471_(\d{3})/g)].map(([, last]) => Number(last));
  plan.above("core/db/locks.ts", "} as const;", `  ${camel}: 471_${String(Math.max(...locks) + 1).padStart(3, "0")},`);
  plan.replace("test/support/database.ts", "    truncate catalog_origin,", `    truncate ${snake}_items, catalog_origin,`);
  plan.replace("core/backup/parts.ts", `    "catalog_origin", "terms",`, `    "${snake}_items", "catalog_origin", "terms",`);

  plan.create(`core/db/migrations/${number}_${snake}.sql`, migration(names));
  plan.create(`core/${kebab}/index.ts`, index(names));
  plan.create(`core/${kebab}/client.ts`, client(names));
  plan.create(`core/${kebab}/import.ts`, importer(names));
  plan.create(`core/${kebab}/items.ts`, items(names));
  plan.create(`cli/${kebab}.ts`, command(names));
  plan.create(`made-up/fake-${kebab}.ts`, fake(names));
  plan.create(`test/${kebab}.test.ts`, test(names));

  return [
    `Read ${title}'s terms first, and write into docs/research/game-data-sources.md what we may keep and show.`,
    `IGDB's name for it, in small letters, has to be the source in external_ids. The scaffold took '${kebab}'.`,
    "npm run verify stops at the new client and its site, until both are on its list of sources. Put them there once the terms are read.",
    "Go on with docs/recipes/data-source.md: matching, scores and the credit on the page are still missing.",
  ];
}
