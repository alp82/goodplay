import { allFiles, read } from "./files.ts";

/** One rule of AGENTS.md or docs/look.md that a program can check. */
export interface Rule {
  /** What holds, as a sentence. */
  says: string;
  /** What to do about it. */
  mend: string;
  /** Every place where it doesn't hold, in plain words and with the file's name. */
  find: (context: { base: string }) => string[] | Promise<string[]>;
}

export interface Broken {
  guard: string;
  says: string;
  mend: string;
  faults: string[];
}

/** Checks all rules of a guard. One that breaks down is a fault too, or a guard could go silent. */
export async function check(guard: string, rules: Rule[], base: string): Promise<Broken[]> {
  const checked = await Promise.all(rules.map(async ({ says, mend, find }): Promise<Broken> => {
    try {
      return { guard, says, mend, faults: await find({ base }) };
    } catch (error) {
      return { guard, says, mend: "The guard itself broke down. Mend it in verify/guards/.", faults: [error instanceof Error ? (error.stack ?? error.message) : String(error)] };
    }
  }));
  return checked.filter(({ faults }) => faults.length > 0);
}

export interface Line {
  file: string;
  number: number;
  text: string;
  /** Such as "app/root.tsx:12". */
  at: string;
}

const COMMENT = /^\s*(\/\*|\*|\/\/|\{\/\*)/;

/** The lines of all files whose name fits. Comments are left out unless they are asked for. */
export function linesIn(files: RegExp, options: { comments?: boolean } = {}): Line[] {
  return allFiles().filter((file) => files.test(file)).flatMap((file) =>
    read(file).split("\n").flatMap((text, index) => (!options.comments && COMMENT.test(text) ? [] : [{ file, number: index + 1, text, at: `${file}:${index + 1}` }])),
  );
}

/** Fails loudly when a guard finds nothing to look at, because then it has lost what it guards. */
export function atLeast<T>(count: number, what: string, found: T[]): T[] {
  if (found.length < count) throw new Error(`Only ${found.length} ${what} found, and there should be ${count} or more. The guard looks in the wrong place.`);
  return found;
}
