import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { read, SCRATCH } from "./files.ts";
import { bin, run } from "./run.ts";

export const BUDGET = "verify/budget.json";
/** The most that a page may weigh, in kilobytes as they travel. */
export interface Budget {
  /** By route, with everything that every page has. */
  scripts: Record<string, number>;
  styles: Record<string, number>;
  /** By address, on the made-up catalog. test/every-page.test.ts measures them. */
  answers: Record<string, number>;
  /** What comes only after a page is there, and that nobody waits for. */
  later: Record<string, number>;
}
const SIGNS = "app/word-planet/effects/signs";
export const readBudget = (): Budget => JSON.parse(read(BUDGET)) as Budget;

export const kilobytes = (content: Buffer | string): number => gzipSync(content).length / 1000;

interface Part {
  module: string;
  imports?: string[];
  css?: string[];
}
interface Manifest {
  entry: Part;
  routes: Record<string, Part & { id: string; hasDefaultExport: boolean }>;
}

/** Each run has its own, so that another one doesn't pull it away while browsers look at it. */
export const FOLDER = join(SCRATCH, `build-${process.pid}`);

/** Builds the site beside build/ and says what is wrong with it. */
export async function build(): Promise<string[]> {
  process.once("exit", () => rmSync(FOLDER, { recursive: true, force: true }));
  const { code, out, late } = await run(bin("react-router"), ["build"], { limit: 120, env: { GOODPLAY_BUILD: FOLDER, NODE_ENV: "production" } });
  if (code === 0) return overBudget();
  return late ? ["The build took longer than two minutes"] : out.trim().split("\n").slice(-20);
}

/** What each page brings along: its own files, and those of every page. */
function weigh(): Pick<Budget, "scripts" | "styles"> {
  const assets = join(FOLDER, "client/assets");
  const name = readdirSync(assets).find((file) => /^manifest-.*\.js$/.test(file));
  if (!name) throw new Error("The build has no manifest, so nobody knows what a page brings along.");
  const text = readFileSync(join(assets, name), "utf8");
  const { entry, routes } = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Manifest;
  const sizes = new Map<string, number>();
  const sizeOf = (path: string) => {
    // The router marks styles like this when a part that loads later needs them too. Vite then adds them again behind all others, and they win over what should win over them.
    if (path.endsWith("#")) throw new Error(`A part that loads later brings ${path.slice(0, -1)} along a second time. Let it import nothing that leads to a page's own files, or name what both need in vite.config.ts.`);
    const size = sizes.get(path) ?? kilobytes(readFileSync(join(FOLDER, "client", path)));
    sizes.set(path, size);
    return size;
  };
  const weight = (files: string[]) => [...new Set(files)].reduce((sum, file) => sum + sizeOf(file), 0);
  const pages = Object.values(routes).filter(({ id, hasDefaultExport }) => id !== "root" && hasDefaultExport);
  const everywhere = [entry, ...Object.values(routes).filter(({ id }) => id === "root")];
  return {
    scripts: Object.fromEntries(pages.map((page) => [page.id, weight([`/assets/${name}`, ...[...everywhere, page].flatMap(({ module, imports = [] }) => [module, ...imports])])])),
    styles: Object.fromEntries(pages.map((page) => [page.id, weight([...everywhere, page].flatMap(({ css = [] }) => css))])),
  };
}

/** The light at the end of a page, and the effects of the planet of words: their script, all signs together, and the largest one. The signs are fetched one by one as they are, and the script is the one that knows their addresses. */
function weighLater(): Budget["later"] {
  const signs = readdirSync(SIGNS).filter((file) => file.endsWith(".webp"));
  const sizes = signs.map((file) => statSync(join(SIGNS, file)).size / 1000);
  const assets = join(FOLDER, "client/assets");
  const knows = new RegExp(`${signs[0]?.replace(".webp", "")}-[\\w-]+\\.webp`);
  const scripts = readdirSync(assets).filter((file) => file.endsWith(".js")).map((file) => readFileSync(join(assets, file), "utf8")).filter((text) => knows.test(text));
  if (scripts.length !== 1) throw new Error(`${scripts.length} scripts know the signs of the planet of words, and it should be the one that loads later.`);
  const end = readdirSync(assets).filter((file) => /^light-.*\.(js|css)$/.test(file));
  if (end.length !== 2) throw new Error(`${end.length} files have the light at the end of a page, and it should be a script and its styles.`);
  return { "light at the end": end.reduce((sum, file) => sum + kilobytes(readFileSync(join(assets, file))), 0), "planet effects": kilobytes(scripts[0]!), "planet signs": sizes.reduce((sum, size) => sum + size, 0), "largest planet sign": Math.max(...sizes) };
}

function overBudget(): string[] {
  const [budget, now, later] = [readBudget(), weigh(), weighLater()];
  const late = Object.entries(later).flatMap(([what, size]) => {
    const most = budget.later[what] ?? 0;
    return size > most ? [`The ${what} weigh ${size.toFixed(1)} kB, and ${most} are the most`] : [];
  });
  return [...late, ...(["scripts", "styles"] as const).flatMap((kind) =>
    Object.entries(now[kind]).flatMap(([page, size]) => {
      const most = budget[kind][page];
      if (most === undefined) return [`${page} is new and has no budget. Its ${kind} weigh ${size.toFixed(1)} kB: write ${Math.ceil(size * 1.05)} into ${BUDGET}, below ${kind}`];
      return size > most ? [`The ${kind} of ${page} weigh ${size.toFixed(1)} kB, and ${most} are the most`] : [];
    }),
  )];
}
