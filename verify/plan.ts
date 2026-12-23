import { allFiles, git, read } from "./files.ts";
import { buildsOn } from "./imports.ts";

export interface Plan {
  lint: string[];
  types: boolean;
  build: boolean;
  /** Test files, the nearest to the change first, each with why it runs. */
  tests: { file: string; why: string }[];
}

const isTest = (file: string) => /^test\/.*\.test\.ts$/.test(file);
const isCode = (file: string) => /\.(ts|tsx|mjs|js)$/.test(file);

/** Another version of a package can break anything. Another script can't. */
function hasOtherPackages(base: string): boolean {
  const packages = (text: string | null) => {
    const { dependencies, devDependencies } = JSON.parse(text ?? "{}") as Record<string, unknown>;
    return JSON.stringify([dependencies, devDependencies]);
  };
  return packages(git("show", `${base}:package.json`)) !== packages(read("package.json"));
}

/** Everything that the change can have broken. */
export function planFor(changed: string[], base: string): Plan {
  const wide = changed.some((file) => file === "vitest.config.ts" || file === "package-lock.json") || (changed.includes("package.json") && hasOtherPackages(base));
  if (wide) return { ...planForAll("package-lock.json, vitest.config.ts or the packages changed"), lint: changed };
  const reached = buildsOn(changed);
  /** "app/components/score.tsx, through app/routes/game.tsx" */
  const why = (test: string) => {
    const way: string[] = [];
    for (let file = reached.get(test)?.through ?? null; file !== null; file = reached.get(file)?.through ?? null) way.push(file);
    if (way.length === 0) return "it changed itself";
    return way.length === 1 ? way[0]! : `${way.at(-1)}, through ${way.slice(0, -1).toReversed().join(", ")}`;
  };
  const tests = [...reached].filter(([file]) => isTest(file)).toSorted(([, a], [, b]) => a.steps - b.steps).map(([file]) => ({ file, why: why(file) }));
  return {
    // Another rule can find something in every file.
    lint: changed.some((file) => file === ".oxlintrc.json" || /^verify\/(lint|doors)/.test(file)) ? allFiles() : changed,
    types: changed.some((file) => isCode(file) || file === "tsconfig.json"),
    build: changed.some((file) => file === "vite.config.ts" || file === "react-router.config.ts") || [...reached.keys()].some((file) => file.startsWith("app/")),
    tests,
  };
}

export const planForAll = (why = "everything"): Plan => ({ lint: allFiles(), types: true, build: true, tests: allFiles().filter(isTest).map((file) => ({ file, why })) });
