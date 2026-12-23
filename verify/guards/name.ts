import { read, textFiles } from "../files.ts";
import { atLeast, type Rule } from "../guard.ts";

/** With one capital, or as two words. The brackets keep this line from finding itself. */
const MISSPELLED = /Good[p]lay|\bGood [P]lay\b/;

/** The numbers of the lines in which the name is written wrong. All in lower or upper case is a technical name. */
export const misspelledIn = (text: string): number[] => text.split("\n").flatMap((line, index) => (MISSPELLED.test(line) ? [index + 1] : []));

export const siteName: Rule[] = [
  {
    says: "The site is called GoodPlay, with a capital P",
    mend: "Write GoodPlay wherever people read it. Repository, package, database, services, cookies, storage keys and `GOODPLAY_…` stay as they are (CONTEXT.md, “The name”).",
    find: () => {
      const files = textFiles();
      atLeast(20, "files with the name", files.filter((file) => read(file).includes("GoodPlay")));
      return files.flatMap((file) => misspelledIn(read(file)).map((line) => `${file}:${line} spells the name wrong`));
    },
  },
];
