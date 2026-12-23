import { posix } from "node:path";
import { allFiles, exists, read } from "../files.ts";
import { atLeast, type Rule } from "../guard.ts";

const docs = () => atLeast(8, "guides", allFiles().filter((file) => file.endsWith(".md")));
const folders = () => new Set(allFiles().flatMap((file) => file.split("/").map((_, index, parts) => parts.slice(0, index).join("/"))));
/** Made on this computer and never committed. */
const MADE_HERE = /^(build|backups|node_modules|\.env|\.react-router|\.accounts)(\/|$)/;

/** In GoodWatch's repository, and the sentence says so. */
const ELSEWHERE = new Set(["docs/critic-scores.md"]);

/** What the guides name already and other branches bring. Each is looked at again as soon as it is here. */
const ARRIVING = ["docs/accounts.md", "docs/upkeep.md", "core/accounts/", "app/account/", "core/upkeep/", "core/backup/", "core/audit/", "core/taste/changes.ts", "app/taste/list.ts"];
const ARRIVING_COMMANDS = ["accounts", "audit"];
const isArriving = (path: string) => ARRIVING.some((part) => `${path}/`.startsWith(part) && !exists(part));

/** A heading as GitHub makes an address of it. */
const anchorOf = (heading: string) => heading.toLowerCase().replace(/[`*]/g, "").replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
const anchorsOf = (file: string) => new Set([...read(file).matchAll(/^#+ (.+)$/gm)].map((match) => anchorOf(match[1]!)));

const at = (file: string, text: string, index: number) => `${file}:${text.slice(0, index).split("\n").length}`;

interface Command {
  at: string;
  /** What follows the name, such as `-- status`. */
  rest: string;
}

/** What a guide tells people to type, without the comment behind it. */
const commandsOf = (text: string, file: string, pattern: RegExp): (Command & { name: string })[] =>
  [...text.matchAll(pattern)].map((match) => ({ at: at(file, text, match.index), name: match[1]!, rest: match[2]!.replace(/\s#.*$/, "") }));

/** Whether a program reads this option, or has this word for one of the things it does. */
function knows(program: string, word: string): boolean {
  if (!word.startsWith("--")) return new RegExp(`\\b${word}\\b["(:]`).test(program);
  const lists = [...program.matchAll(/readFlags\(\[([^\]]*)\]/g)].map((match) => match[1]!);
  return lists.some((list) => list.includes(`"${word.slice(2)}"`)) || new RegExp(`"${word}["=]`).test(program);
}

export const guides: Rule[] = [
  {
    says: "Every link in the guides leads somewhere",
    mend: "Write the path or the heading as it is now.",
    find: () => docs().flatMap((file) => {
      const text = read(file);
      return [...text.matchAll(/\]\((?![a-z]+:)([^)#\s]*)(?:#([^)\s]*))?\)/gi)].flatMap((match) => {
        const target = match[1] ? posix.normalize(posix.join(posix.dirname(file), decodeURI(match[1]))).replace(/\/$/, "") : file;
        if (!exists(target)) return isArriving(target) ? [] : [`${at(file, text, match.index)} leads nowhere: ${match[1]}`];
        return match[2] && target.endsWith(".md") && !anchorsOf(target).has(match[2]) ? [`${at(file, text, match.index)}: ${target} has no heading for #${match[2]}`] : [];
      });
    }),
  },
  {
    says: "Every path named in the guides exists",
    mend: "Write the path as it is now, or take the sentence out.",
    find: () => {
      const known = folders();
      const top = new Set([...known].filter((folder) => folder && !folder.includes("/")));
      return docs().flatMap((file) => {
        const text = read(file);
        // Only what begins with a folder of this repository is a path. `pick.tsx` alone and `/for-you` aren't.
        return [...text.matchAll(/`([\w.@-]+\/[\w./@+-]*)`/g)].filter((match) => top.has(match[1]!.split("/")[0]!) && !MADE_HERE.test(match[1]!) && !ELSEWHERE.has(match[1]!) && !isArriving(match[1]!))
          .filter((match) => !known.has(match[1]!.replace(/\/$/, "")) && !exists(match[1]!)).map((match) => `${at(file, text, match.index)} names ${match[1]}, which isn't there`);
      });
    },
  },
  {
    says: "Every command named in the guides exists",
    mend: "Write the command as it is now. The scripts are in package.json, and a command's own words are in cli/.",
    find: () => {
      const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
      return docs().flatMap((file) => {
        const text = read(file);
        // Each of these runs a file of ours, and what it is told has to stand in there.
        const told = ({ at: place, name, rest }: Command & { name: string }, program: string | undefined) => {
          if (!program || !exists(program)) return [];
          const words = [...rest.matchAll(/(?:^|\s)((?:--)?[a-z][a-z-]+)(?==|\s|$)/g)].map((match) => match[1]!);
          return words.filter((word) => !knows(read(program), word)).map((word) => `${place}: ${name} doesn't know ${word}`);
        };
        const ours = commandsOf(text, file, /\bnpm (?:run )?([a-z][a-z:]*)((?: -- [^`\n]*)?)/g).filter(({ name }) => !["ci", "install", "exec", "start", "test"].includes(name) && (scripts[name] || !ARRIVING_COMMANDS.includes(name)));
        const direct = commandsOf(text, file, /\bnode ((?:cli|verify)\/[\w-]+\.ts)([^`\n]*)/g);
        return [
          ...ours.flatMap((command) => (scripts[command.name] === undefined ? [`${command.at}: npm run ${command.name} doesn't exist`] : told({ ...command, rest: command.rest.replace(/^ -- /, "") }, /node ((?:cli|verify)\/[\w-]+\.ts)/.exec(scripts[command.name]!)?.[1]))),
          ...direct.flatMap((command) => (exists(command.name) ? told({ ...command, rest: command.rest.replace(/[\w.-]+\.json(?:l\.gz)?|<[^>]*>/g, "") }, command.name) : [`${command.at}: ${command.name} doesn't exist`])),
        ];
      });
    },
  },
  {
    says: "Something named in the guides is still to arrive",
    mend: "All of it is here now. Take ARRIVING and what uses it out of verify/guards/docs.ts.",
    find: () => (ARRIVING.every(exists) ? ["Nothing is"] : []),
  },
  {
    says: "Every script in package.json runs a file that exists",
    mend: "Name the file as it is now.",
    find: () => {
      const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
      return Object.entries(scripts).flatMap(([name, script]) => [...script.matchAll(/node ([\w./-]+\.(?:ts|mjs))/g)].filter((match) => !exists(match[1]!)).map((match) => `package.json: ${name} runs ${match[1]}, which isn't there`));
    },
  },
];
