import { posix } from "node:path";
import { allFiles, read } from "./files.ts";

/** One file that another one needs. */
export interface Import {
  file: string;
  line: number;
  /** `import type` is gone when the program runs. */
  isType: boolean;
}

const CODE = /\.(ts|tsx|mjs|js|css)$/;
const TRIES = ["", ".ts", ".tsx", "/index.ts"];
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?(?:[\w*{][^"';]*?\sfrom\s+)?"([^"\n]+)"|\bimport\("([^"\n]+)"\)/g;
/** Any file that is only named, as in `spawn(node, ["cli/fingerprint.ts"])`, `url("./fx/burst.webp")` or `read("ops/online/compose.yaml")`. */
const NAMED = /["'(]([\w@./+-]*\.\w+|Dockerfile)(?:\?\w+)?["')]/g;
/** What stands behind a name that is no file. */
const BEHIND: Record<string, string[]> = { "virtual:react-router/server-build": ["app/root.tsx", "app/routes.ts", "react-router.config.ts", "vite.config.ts"] };
/** The migrations are read as a folder, and so are the judged lists. */
const FOLDERS: Record<string, string> = { "core/db/migrate.ts": "core/db/migrations/", "core/judged/lists.ts": "core/judged/lists/" };
/** It names the programs that it starts without their folder. */
const PROGRAMS: Record<string, string> = { "test/commands.test.ts": "cli" };
/** It looks into every file that has a heading in this document. */
const NUMBERS = { test: "test/numbers.test.ts", page: "docs/numbers.md" };

let found: Map<string, Import[]> | undefined;

/** What each file imports or names, all of the repository in a tenth of a second. */
export function importsOf(): Map<string, Import[]> {
  found ??= readAll();
  return found;
}

function readAll(): Map<string, Import[]> {
  const known = new Set(allFiles());
  const find = (from: string, name: string) => {
    const beside = posix.join(posix.dirname(from), name);
    const places = [beside, ...(/^\.\.?\//.test(name) ? [] : [name]), ...(PROGRAMS[from] ? [posix.join(PROGRAMS[from], name)] : [])];
    return places.flatMap((place) => TRIES.map((end) => place + end)).find((file) => known.has(file));
  };
  return new Map([...known].filter((file) => CODE.test(file)).map((from) => {
    const text = read(from);
    const imports: Import[] = [];
    const add = (name: string, index: number, isType: boolean) => {
      const line = text.slice(0, index).split("\n").length;
      for (const file of BEHIND[name] ?? [find(from, name.replace(/\?\w+$/, ""))]) if (file && file !== from) imports.push({ file, line, isType });
    };
    const quotes = new Set<number>();
    for (const match of text.matchAll(IMPORT)) {
      const name = match[2] ?? match[3]!;
      const quote = match.index + match[0].lastIndexOf(`"${name}`);
      quotes.add(quote);
      // `import { type Game, type Side }` brings nothing along either.
      const named = /^\s*import\s+\{([^}]*)\}/.exec(match[0])?.[1]?.split(",").filter((one) => one.trim());
      add(name, quote, match[1] !== undefined || (named?.every((one) => one.trim().startsWith("type ")) ?? false));
    }
    // The checks and the scaffold name many files that they only look at or write into.
    if (!/^(verify\/|scaffold\/|test\/scaffold)/.test(from)) for (const match of text.matchAll(NAMED)) if (!quotes.has(match.index)) add(match[1]!, match.index, false);
    for (const match of text.matchAll(/"(virtual:[^"]+)"/g)) add(match[1]!, match.index, false);
    const folder = FOLDERS[from];
    if (folder) for (const file of known) if (file.startsWith(folder)) imports.push({ file, line: 1, isType: false });
    if (from === NUMBERS.test) for (const line of read(NUMBERS.page).split("\n")) for (const file of /^### `(.+)`/.exec(line)?.slice(1) ?? []) imports.push({ file, line: 1, isType: false });
    return [from, imports] as const;
  }));
}

/** All that builds on these files, each with the number of steps to it and the file it was reached from. */
export function buildsOn(files: string[]): Map<string, { steps: number; through: string | null }> {
  const importers = new Map<string, string[]>();
  for (const [from, imports] of importsOf()) {
    for (const { file, isType } of imports) {
      if (isType) continue;
      const list = importers.get(file);
      if (list) list.push(from);
      else importers.set(file, [from]);
    }
  }
  const reached = new Map(files.map((file) => [file, { steps: 0, through: null as string | null }]));
  // A map can grow while it is walked through, and the new entries come at its end.
  for (const [file, { steps }] of reached) {
    for (const from of importers.get(file) ?? []) if (!reached.has(from)) reached.set(from, { steps: steps + 1, through: file });
  }
  return reached;
}
