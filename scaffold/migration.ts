import type { Names } from "./names.ts";
import { type Plan, ScaffoldError } from "./plan.ts";

/** The files are applied in the order of their names. `taken` are all numbers that any branch uses. */
export function nextMigration(taken: number[], wanted?: number): string {
  if (wanted !== undefined && taken.includes(wanted)) throw new ScaffoldError(`Migration ${wanted} is there already.`);
  return String(wanted ?? Math.max(0, ...taken) + 1).padStart(3, "0");
}

export function addMigration(plan: Plan, { snake }: Names, number: string, alter?: string): string[] {
  if (alter !== undefined && !/^[a-z][a-z_]*$/.test(alter)) throw new ScaffoldError("Name the table that gets the column: --alter=catalog.");
  plan.create(`core/db/migrations/${number}_${snake}.sql`, alter ? newColumn(alter, snake) : newTable(snake));
  return [
    `${number} is free on every branch and in every worktree here. Ask whether somebody else was promised it, and pass --number= if so.`,
    "Correct it before anybody applies it. From then on it is never edited, and a change gets the next number.",
    alter
      ? `Fill it where ${alter} is filled. Until npm run rebuild ran, every row has the default.`
      : "Give the table its place in TABLES, in core/backup/parts.ts. If it doesn't hang on games, name it in emptyDatabase, in test/support/database.ts.",
    "Go on with docs/recipes/table-and-command.md.",
  ];
}

const newTable = (name: string) => `-- SCAFFOLD: what the table holds, who writes it, and whether it can be calculated again.
create table ${name} (
  game_id int primary key references games on delete cascade
);
`;

const newColumn = (table: string, name: string) => `-- SCAFFOLD: what the column says, and who fills it.
alter table ${table} add column ${name} boolean not null default false;
`;
