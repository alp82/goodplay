import { addCommand } from "./command.ts";
import { addMigration, nextMigration } from "./migration.ts";
import { namesOf } from "./names.ts";
import { addPage } from "./page.ts";
import { type Change, Plan, ScaffoldError } from "./plan.ts";
import { addSource } from "./source.ts";

export const KINDS = ["page", "source", "migration", "command"] as const;
export type Kind = (typeof KINDS)[number];

export interface ScaffoldOptions {
  /** The folder of the project. */
  root: string;
  kind: string;
  name: string;
  /** What people read, where the name alone doesn't say it, such as "GOG" for gog. */
  title?: string | undefined;
  /** A migration for a column in this table, instead of one for a new table. */
  alter?: string | undefined;
  /** The numbers of all migrations, on other branches too. */
  migrations: number[];
  /** A number for the migration that was agreed on, instead of the next free one. */
  number?: number | undefined;
  /** Only works out what it would do. */
  dry?: boolean;
}

/** Makes the files that are always the same. What has to be thought about is marked with SCAFFOLD. */
export function scaffold({ root, kind, name, title, alter, migrations, number, dry = false }: ScaffoldOptions): { changes: Change[]; next: string[] } {
  const plan = new Plan(root);
  const names = namesOf(name, title);
  const makes: Record<Kind, () => string[]> = {
    page: () => addPage(plan, names),
    source: () => addSource(plan, names, nextMigration(migrations, number)),
    migration: () => addMigration(plan, names, nextMigration(migrations, number), alter),
    command: () => addCommand(plan, names),
  };
  if (!Object.hasOwn(makes, kind)) throw new ScaffoldError(`"${kind}" can't be made. These can: ${KINDS.join(", ")}.`);
  const next = makes[kind as Kind]();
  if (!dry) plan.write();
  return { changes: plan.changes, next };
}
