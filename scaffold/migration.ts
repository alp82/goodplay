import type { Names } from "./names.ts";
import { type Plan, ScaffoldError } from "./plan.ts";

/** The files are applied in the order of their names. `taken` are all numbers that any branch uses. */
export function nextMigration(taken: number[], wanted?: number): string {
  if (wanted !== undefined && taken.includes(wanted)) throw new ScaffoldError(`Migration ${wanted} is there already.`);
  return String(wanted ?? Math.max(0, ...taken) + 1).padStart(3, "0");
}

export function addMigration(plan: Plan, { snake }: Names, number: string): string[] {
  plan.create(`core/db/migrations/${number}_${snake}.sql`, `-- SCAFFOLD: what the table holds, who writes it, and whether it can be calculated again.
create table ${snake} (
  game_id int primary key references games on delete cascade
);
`);
  return [
    "Correct it before anybody applies it. From then on it is never edited, and a change gets the next number.",
    "A table that doesn't hang on games has to be named in emptyDatabase, in test/support/database.ts.",
    "Go on with docs/recipes/table-and-command.md.",
  ];
}
