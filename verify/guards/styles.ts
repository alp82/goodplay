import { atLeast, linesIn, type Rule } from "../guard.ts";

export const styles: Rule[] = [
  {
    says: "One block of styles gives a variable only one value",
    mend: "Give the second one another name. Whatever uses the first gets the value of the second without a word, and a line around twenty things is gone.",
    find: () => {
      const faults: string[] = [];
      let blocks: Set<string>[] = [];
      let now = "";
      for (const { file, at, text } of atLeast(100, "lines of styles", linesIn(/^app\/.*\.css$/))) {
        if (file !== now) [now, blocks] = [file, []];
        for (const [part, name] of text.matchAll(/[{}]|(--[\w-]+)\s*:/g)) {
          if (part === "{") blocks.push(new Set());
          else if (part === "}") blocks.pop();
          else if (name && blocks.at(-1)?.has(name)) faults.push(`${at} gives ${name} a second value`);
          else if (name) blocks.at(-1)?.add(name);
        }
      }
      return faults;
    },
  },
];
