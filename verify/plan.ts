import { allFiles, git, read } from "./files.ts";
import { buildsOn, importsOf } from "./imports.ts";
import { PARTS, type Share } from "./parts.ts";

export interface Plan {
  lint: string[];
  types: boolean;
  build: boolean;
  /** Test files, the nearest to the change first, each with why it runs. */
  tests: { file: string; why: string }[];
  /** What is looked at in a browser: a page by its name, a browser test by its file, or EVERYTHING. */
  looks: { name: string; why: string }[];
  /** Nothing but these looks, because other computers do the rest. */
  share?: Share;
  /** Only a change that would open every page leaves the browsers to GitHub. */
  deferred?: boolean;
}
export const EVERYTHING = "every page";

const isTest = (file: string) => /^test\/.*\.test\.ts$/.test(file);
const isBrowserTest = (file: string) => /^test\/browser\/.*\.spec\.ts$/.test(file);
/** Every page is made with these. */
const EVERYWHERE = ["app/root.tsx", "playwright.config.ts"];
const SETTINGS = ["app/routes.ts", "vite.config.ts", "react-router.config.ts"];
const isCode = (file: string) => /\.(ts|tsx|mjs|js)$/.test(file);

/** Another version of a package can break anything. Another script can't. */
function hasOtherPackages(base: string): boolean {
  const packages = (text: string | null) => {
    const { dependencies, devDependencies } = JSON.parse(text ?? "{}") as Record<string, unknown>;
    return JSON.stringify([dependencies, devDependencies]);
  };
  return packages(git("show", `${base}:package.json`)) !== packages(read("package.json"));
}

type Reached = ReturnType<typeof buildsOn>;

/** "app/components/score.tsx, through app/routes/game.tsx" */
function whyOf(reached: Reached, reaches: string): string {
  const way: string[] = [];
  for (let file = reached.get(reaches)?.through ?? null; file !== null; file = reached.get(file)?.through ?? null) way.push(file);
  if (way.length === 0) return "it changed itself";
  return way.length === 1 ? way[0]! : `${way.at(-1)}, through ${way.slice(0, -1).toReversed().join(", ")}`;
}

function looksFor(changed: string[], reached: Reached): Plan["looks"] {
  const pages = new Map<string, string>();
  const add = (from: Reached, before = "") => {
    for (const file of from.keys()) if (EVERYWHERE.includes(file) || /^app\/routes\/.*\.tsx$/.test(file)) pages.set(file, pages.get(file) ?? before + whyOf(from, file));
  };
  add(reached);
  // A page asks these while it is open, and knows only the type of their answers.
  for (const asked of [...reached.keys()].filter((file) => /^app\/routes\/.*\.ts$/.test(file))) {
    const askers = [...importsOf()].filter(([, imports]) => imports.some(({ file, isType }) => isType && file === asked)).map(([file]) => file);
    add(buildsOn(askers), `${asked}, which it asks, and `);
  }
  const all = changed.find((file) => SETTINGS.includes(file)) ?? EVERYWHERE.map((file) => pages.get(file) && `${file}: ${pages.get(file)}`).find(Boolean);
  if (all) return [{ name: EVERYTHING, why: all }];
  // They know the pages only by a list, and what makes a page is counted above.
  const own = buildsOn(changed.filter((file) => file.startsWith("test/")));
  const tests = [...own.keys()].filter(isBrowserTest).map((file) => ({ name: file, why: whyOf(own, file) }));
  return [...[...pages].map(([file, why]) => ({ name: nameOfPage(file), why })), ...tests];
}
/** "game" for app/routes/game.tsx, which is what the browser tests call it. */
const nameOfPage = (file: string) => file.replace(/^app\/routes\/|\.tsx$/g, "");

/** Everything that the change can have broken. */
export function planFor(changed: string[], base: string): Plan {
  const wide = changed.some((file) => file === "vitest.config.ts" || file === "package-lock.json") || (changed.includes("package.json") && hasOtherPackages(base));
  if (wide) return { ...planForAll("package-lock.json, vitest.config.ts or the packages changed"), lint: changed };
  const reached = buildsOn(changed);
  const tests = [...reached].filter(([file]) => isTest(file)).toSorted(([, a], [, b]) => a.steps - b.steps).map(([file]) => ({ file, why: whyOf(reached, file) }));
  return {
    // Another rule can find something in every file.
    lint: changed.some((file) => file === ".oxlintrc.json" || /^verify\/(lint|doors)/.test(file)) ? allFiles() : changed,
    types: changed.some((file) => isCode(file) || file === "tsconfig.json"),
    build: changed.some((file) => file === "vite.config.ts" || file === "react-router.config.ts") || [...reached.keys()].some((file) => file.startsWith("app/")),
    tests,
    looks: looksFor(changed, reached),
  };
}

export function planForLocal(changed: string[], base: string): Plan {
  const plan = planFor(changed, base);
  return plan.looks[0]?.name === EVERYTHING ? { ...plan, types: true, build: true, looks: [], deferred: true } : plan;
}

export const planForAll = (why = "everything"): Plan => ({ lint: allFiles(), types: true, build: true, tests: allFiles().filter(isTest).map((file) => ({ file, why })), looks: [{ name: EVERYTHING, why }] });

/** One of PARTS. Together they are what planForAll gives. */
export function planForPart(name: string): Plan {
  const [all, share] = [planForAll(), PARTS.get(name)];
  return share ? { lint: [], types: false, build: false, tests: [], looks: all.looks, share } : { ...all, looks: [] };
}
