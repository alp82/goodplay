import { allFiles, git, read } from "../files.ts";
import { atLeast, type Rule } from "../guard.ts";

const FOLDER = "core/db/migrations/";
const migrations = () => atLeast(5, "migrations", allFiles().filter((file) => file.startsWith(FOLDER))).map((file) => ({ file, name: file.slice(FOLDER.length) }));

export const databases: Rule[] = [
  {
    says: "An applied migration is never edited",
    mend: "Put the file back (`git checkout main -- <file>`) and write the change into a migration with the next number. Databases that have applied it never look at it again.",
    find: ({ base }) => {
      const before = (git("ls-tree", "-r", "--name-only", base, FOLDER) ?? "").split("\n").filter(Boolean);
      const now = new Set(migrations().map(({ file }) => file));
      return before.flatMap((file) => {
        if (!now.has(file)) return [`${file} is gone`];
        return git("show", `${base}:${file}`) === read(file).trim() ? [] : [`${file} was edited`];
      });
    },
  },
  {
    says: "Every migration has a number of its own",
    mend: "Take the next free number. Ask who else is adding one right now: two branches can't see each other's.",
    find: () => {
      const all = migrations();
      const byNumber = Map.groupBy(all, ({ name }) => /^\d{3}_[a-z0-9_]+\.sql$/.exec(name)?.[0].slice(0, 3) ?? "none");
      return [...byNumber].flatMap(([number, files]) => (number === "none" ? files.map(({ file }) => `${file} isn't named like 012_what_it_does.sql`) : files.length > 1 ? [`${files.map(({ file }) => file).join(" and ")} have the same number`] : []));
    },
  },
];
