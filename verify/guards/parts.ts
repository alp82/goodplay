import { read } from "../files.ts";
import { atLeast, type Rule } from "../guard.ts";
import { PARTS } from "../parts.ts";

const WORKFLOW = ".github/workflows/verify.yml";
/** Everything that comes after the check, and needs it. */
const AFTER = ["live"];

/** The jobs by their name, each with its lines. */
function jobs(): Map<string, string> {
  const [, all = ""] = read(WORKFLOW).split(/^jobs:\n/m);
  const found = [...all.matchAll(/^ {2}([\w-]+):\n((?: {4}.*\n|\n| {2}#.*\n)*)/gm)].map(([, name = "", lines = ""]): [string, string] => [name, lines]);
  return new Map(atLeast(3, `jobs in ${WORKFLOW}`, found));
}
const listOf = (lines: string, name: string) => new RegExp(`^ *${name}: \\[?([^\\]\\n]*)`, "m").exec(lines)?.[1]!.split(",").map((one) => one.trim()) ?? [];

export const parts: Rule[] = [
  {
    says: "GitHub checks every part of `npm run verify -- --all`",
    mend: `Write the parts of verify/parts.ts into the matrix of ${WORKFLOW}: [${[...PARTS.keys()].join(", ")}].`,
    find: () => {
      const there = listOf(jobs().get("part") ?? "", "part");
      return [...[...PARTS.keys()].filter((name) => !there.includes(name)).map((name) => `${WORKFLOW} leaves ${name} out`), ...there.filter((name) => !PARTS.has(name)).map((name) => `${WORKFLOW} asks for ${name || "nothing"}, which is no part`)];
    },
  },
  {
    says: "Nothing goes online before all of it was checked",
    mend: "The job `verify` needs all others with `if: always()` and is red unless they are fine, because GitHub takes a job that was skipped for one that is fine. What comes after it needs `verify`.",
    find: () => {
      const all = jobs();
      const last = all.get("verify") ?? "";
      const needs = listOf(last, "needs");
      return [
        ...[...all.keys()].filter((name) => name !== "verify" && !AFTER.includes(name) && !needs.includes(name)).map((name) => `${WORKFLOW}: verify doesn't need ${name}`),
        ...(/^ {4}if: always\(\)$/m.test(last) ? [] : [`${WORKFLOW}: verify is skipped when a part fails`]),
        ...(last.includes("join(needs.*.result") ? [] : [`${WORKFLOW}: verify doesn't look at how the others ended`]),
        ...AFTER.map((name) => ({ name, lines: all.get(name) ?? "" })).filter(({ lines }) => !listOf(lines, "needs").includes("verify") || /always\(\)|failure\(\)|cancelled\(\)/.test(lines)).map(({ name }) => `${WORKFLOW}: ${name} doesn't wait for a verify that is fine`),
      ];
    },
  },
];
