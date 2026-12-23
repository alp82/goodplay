import { addScript } from "./command.ts";
import { keyOf, type Names } from "./names.ts";
import type { Plan } from "./plan.ts";
import { client, command, entry, importer, index, items, migration } from "./source-files.ts";
import { fake, test } from "./source-tests.ts";

/** A source that is asked about one game after another, by the id that IGDB knows. */
export function addSource(plan: Plan, names: Names, number: string): string[] {
  const { kebab, snake, camel, title } = names;
  addScript(plan, names);
  plan.above("core/sources.ts", "} as const satisfies Record<string, SourceEntry>;", entry(names));
  addStep(plan, names);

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
    "npm run verify stops until its terms are written down, it is credited, and the site it is asked at is on the list in verify/guards/sources.ts.",
    "Go on with docs/recipes/data-source.md: matching and scores are still missing.",
  ];
}

/** Upkeep asks every source by itself. */
function addStep(plan: Plan, { kebab, pascal, title }: Names): void {
  const key = keyOf(kebab);
  const made = `create${pascal}Client`;
  plan.above("core/upkeep/schedule.ts", '  rebuild: { title: "Rebuild"', `  ${key}: { title: ${JSON.stringify(title)}, every: 7 * DAY, late: 21 * DAY, longest: 3 * HOUR },`);
  plan.above("core/upkeep/steps.ts", 'import { importWikidata }', `import { import${pascal}, type ${pascal}Client } from "../${kebab}/index.ts";`);
  plan.above("core/upkeep/steps.ts", "  /** For the pauses between two calls to Steam. */", `  ${key}: () => ${pascal}Client;`);
  plan.above("core/upkeep/steps.ts", "  async rebuild({ sql, signal, now, log, trust }) {", `  async ${key}({ sql, sources, signal, now, log }) {
    const { asked, stored, ended } = await import${pascal}({ sql, client: sources${kebab === key ? `.${kebab}` : `[${key}]`}(), signal, now, log });
    if (ended === "refused" || ended === "too many errors") throw new Error(\`${title.replaceAll("`", "'")}: \${ended} after \${asked} questions.\`);
    return { counts: { asked, stored }, stopped: ended === "stopped" };
  },
`);
  plan.above("cli/upkeep.ts", 'import { describeStatus,', `import { ${made} } from "../core/${kebab}/index.ts";`);
  plan.above("cli/upkeep.ts", "        wikidata: () => new WikidataClient({ log }),", `        ${key}: () => ${made}(),`);
  plan.above("test/support/sources.ts", 'import type { Sources }', `import { ${made} } from "../../core/${kebab}/index.ts";`);
  plan.above("test/support/sources.ts", "  steamPace: { clock: hurried, spacing: 1 },", `  // SCAFFOLD: the made-up server of its own, started in upkeep.ts beside this file. Nobody answers at this address.
  ${key}: () => ${made}({ apiUrl: "http://127.0.0.1:9" }),`);
}
