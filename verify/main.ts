import { baseOf, changedSince, exists, git, read } from "./files.ts";
import { check } from "./guard.ts";
import { databases } from "./guards/migrations.ts";
import { feel } from "./guards/feel.ts";
import { guides } from "./guards/docs.ts";
import { languages } from "./guards/languages.ts";
import { lint } from "./lint.ts";
import { FULL_LIMIT, listLooks, look } from "./looks.ts";
import { EVERYTHING, type Plan, planForLocal, planForAll, planForPart } from "./plan.ts";
import { ownSettings } from "./guards/own-settings.ts";
import { PARTS } from "./parts.ts";
import { parts } from "./guards/parts.ts";
import { privacy } from "./guards/privacy.ts";
import { ratchet } from "./guards/ratchet.ts";
import { bin, mustQueue, run, runBig } from "./run.ts";
import { scores } from "./guards/scores.ts";
import { secrets } from "./guards/secrets.ts";
import { siteName } from "./guards/name.ts";
import { sources } from "./guards/sources.ts";
import { steady } from "./guards/steady.ts";
import { styles } from "./guards/styles.ts";
import { startDatabase, test, type Tested } from "./tests.ts";
import { texts } from "./guards/texts.ts";
import { build } from "./weight.ts";

/**
 * `npm run verify` says whether a change is fine. docs/verify.md explains it.
 *
 *   npm run verify                      what differs from main, and what builds on it
 *   npm run verify -- --base=<commit>   what differs from another commit, such as HEAD
 *   npm run verify -- --list            what would run and why
 *   npm run verify -- --all             everything, also the build
 *   npm run verify -- --all --part=code one of the parts that GitHub checks at the same time
 */
const GUARDS = { sources, "own settings": ownSettings, privacy, secrets, migrations: databases, scores, texts, languages, feel, docs: guides, steady, styles, name: siteName, parts, ratchet };
/** So many test files, the nearest to the change, run at once. More are a big job, and those wait for their turn. */
const NEAR = 12;

/** One line of the report, and what is wrong below it. */
interface Row {
  name: string;
  what: string;
  seconds: number;
  faults: string[];
}

const count = (number: number, one: string, many: string) => `${number} ${number === 1 ? one : many}`;

const timed = async (name: string, what: string, work: () => Promise<string[]>): Promise<Row> => {
  const start = performance.now();
  const faults = await work();
  return { name, what, faults, seconds: (performance.now() - start) / 1000 };
};

async function guard(base: string): Promise<string[]> {
  const broken = await Promise.all(Object.entries(GUARDS).map(([name, rules]) => check(name, rules, base)));
  return broken.flat().flatMap(({ guard: name, says, mend, faults }) => [
    `${name}: ${says}. But:`, ...faults.slice(0, 15).map((fault) => `    ${fault}`), ...(faults.length > 15 ? [`    and ${faults.length - 15} more`] : []), `  To mend it: ${mend}`,
  ]);
}

async function types(): Promise<string[]> {
  const generated = await run(bin("react-router"), ["typegen"]);
  if (generated.code !== 0) return generated.out.trim().split("\n").slice(0, 20);
  const { code, out } = await run(bin("tsc"), []);
  return code === 0 ? [] : out.trim().split("\n").slice(0, 25);
}

function tell(row: Row): Row {
  console.log(`  ${row.faults.length > 0 ? "FAILED" : "ok    "}  ${row.name.padEnd(8)}${`${row.seconds.toFixed(1)} s`.padStart(8)}   ${row.what}`);
  if (row.faults.length > 0) console.log(`\n${row.faults.map((line) => `    ${line}`).join("\n")}\n`);
  return row;
}

const tellTests = ({ faults, count: tests, seconds, slow, leftOut }: Tested, where: string, name = "tests"): Row => {
  const row = tell({ name, what: `${tests} ${where}`, seconds, faults });
  for (const one of slow) console.log(`          slow: ${one}`);
  if (leftOut) console.log(`          ${leftOut}`);
  return row;
};

/** The quick part first, and the big one only when that was fine. */
async function runAll(plan: Plan, base: string): Promise<{ rows: Row[]; waited: number }> {
  const { lint: files, types: hasTypes, build: hasBuild, tests, looks, share } = plan;
  const near = tests.slice(0, tests.length <= NEAR ? undefined : NEAR).map(({ file }) => file);
  const rest = tests.slice(near.length).map(({ file }) => file);
  const quick = share ? [] : [
    timed("guards", `${Object.values(GUARDS).flat().length} rules`, () => guard(base)).then(tell),
    timed("lint", count(files.length, "file", "files"), () => lint(files)).then(tell),
    ...(hasTypes ? [timed("types", "the whole project", types).then(tell)] : []),
    ...(hasBuild ? [timed("build", "and the weight of each page", build).then(tell)] : []),
  ];
  const missing = tests.length + looks.length > 0 ? await startDatabase() : null;
  const rows = [...(await Promise.all(quick))];
  if (missing) return { rows: [...rows, tell({ name: "tests", what: "didn't run", seconds: 0, faults: [missing] })], waited: 0 };
  if (near.length > 0) rows.push(tellTests(await test("near", near), `in ${count(near.length, "file", "files")}`));
  const big = [...(looks.length > 0 ? [whatIsLookedAt(plan)] : []), ...(rest.length > 0 ? [`${rest.length} more test files`] : [])].join(" and ");
  if (!big) return { rows, waited: 0 };
  if (rows.some(({ faults }) => faults.length > 0)) {
    console.log(`  ...     ${big} wait until this is mended`);
    return { rows, waited: 0 };
  }
  if (mustQueue) console.log(`  ...     ${big}, once one of the computer's places for big jobs is free`);
  const start = performance.now();
  const jobs = [
    ...(looks.length > 0 ? [() => look(plan).then((seen) => ({ seen, row: tellTests(seen, `looks at ${whatIsLookedAt(plan)}`, "browser") }))] : []),
    ...(rest.length > 0 ? [() => test("rest", rest, { isBig: true }).then((seen) => ({ seen, row: tellTests(seen, `in ${rest.length} files`) }))] : []),
  ];
  // In the queue each has a place of its own. Without one they would take the computer away from each other.
  const done = mustQueue ? await Promise.all(jobs.map((job) => job())) : [];
  if (!mustQueue) for (const job of jobs) done.push(await job());
  const waited = mustQueue ? (performance.now() - start) / 1000 - Math.max(...done.map(({ seen }) => seen.seconds)) : 0;
  return { rows: [...rows, ...done.map(({ row }) => row)], waited };
}

const whatIsLookedAt = ({ looks, share }: Plan) => (share ? `every page in ${share.browser}, ${share.number} of ${share.of}` : looks[0]!.name === EVERYTHING ? "every page" : looks.length > 4 ? `${looks.length} pages and journeys` : looks.map(({ name }) => name.replace(/^test\/browser\//, "")).join(", "));

function show({ lint: files, types: hasTypes, build: hasBuild, tests, looks, share }: Plan): void {
  if (!share) {
    console.log(`  guards  ${Object.keys(GUARDS).join(", ")}: always, for the whole repository`);
    console.log(`  lint    ${count(files.length, "file", "files")}`);
  }
  if (hasTypes) console.log("  types   the whole project, because code changed");
  if (hasBuild) console.log("  build   a page builds on the change, so its weight is measured");
  for (const { file, why } of tests) console.log(`  tests   ${file}  because of ${why}`);
  for (const { name, why } of looks) console.log(`  browser ${name}  because of ${why}`);
}

const valueOf = (args: string[], option: "--base=" | "--part=") => args.find((argument) => argument.startsWith(option))?.slice(option.length);

/** Why nothing can run at all, or null. */
function whyNot(args: string[]): string | null {
  const unknown = args.find((argument) => !/^--(all|list|base=.+|part=.+)$/.test(argument));
  if (unknown) return `verify doesn't know ${unknown}. It knows --all, --list, --base=<commit> and --part=<name>.`;
  const part = valueOf(args, "--part=");
  if (part !== undefined && !(PARTS.has(part) && args.includes("--all"))) return `verify cuts only --all into parts: ${[...PARTS.keys()].map((name) => `--all --part=${name}`).join(", ")}.`;
  const { dependencies, devDependencies } = JSON.parse(read("package.json")) as Record<string, Record<string, string>>;
  const missing = Object.keys({ ...dependencies, ...devDependencies }).find((name) => !exists(`node_modules/${name}`));
  return missing ? `verify: ${missing} isn't installed here. Run \`npm ci\` first.` : null;
}

async function main(args: string[]): Promise<number> {
  const problem = whyNot(args);
  if (problem) {
    console.log(problem);
    return 2;
  }
  const part = valueOf(args, "--part=");
  const isAll = args.includes("--all");
  const isList = args.includes("--list");
  // Everything at once is a big job from its first moment on.
  if (isAll && !isList && mustQueue) {
    console.log("verify: waits for one of the computer's places for big jobs");
    const { code, out } = await runBig(process.execPath, [import.meta.filename, ...args], { limit: part ? 900 : 900 + FULL_LIMIT });
    console.log(out.trim());
    return code;
  }
  const start = performance.now();
  const base = baseOf(valueOf(args, "--base="));
  const changed = changedSince(base);
  const plan = part ? planForPart(part) : isAll ? planForAll() : planForLocal(changed, base);
  console.log(`verify: ${part ? `the part ${part} of everything` : isAll ? "everything" : count(changed.length, "file differs", "files differ")} from ${git("log", "-1", "--format=%h %s", base)?.slice(0, 70)}`);
  if (plan.deferred) {
    const total = await listLooks();
    if (!total) {
      console.log("verify: FAILED to count browser looks. Run `npx playwright test --list --reporter=list` for details.");
      return 1;
    }
    console.log(`  SKIPPED browser  ${total} looks left to GitHub. Run them here with npm run verify -- --all`);
  }
  if (isList) {
    show(plan);
    return 0;
  }
  const { rows, waited } = await runAll(plan, base);
  const failed = rows.filter(({ faults }) => faults.length > 0).map(({ name }) => name);
  const time = `${Math.max(1, Math.round((performance.now() - start) / 1000 - waited))} s${waited > 2 ? `, and ${Math.round(waited)} s of waiting` : ""}`;
  console.log(failed.length > 0 ? `verify: FAILED (${failed.join(", ")}) in ${time}. How to mend each: docs/verify.md` : `verify: ok in ${time}`);
  return failed.length > 0 ? 1 : 0;
}

process.exitCode = await main(process.argv.slice(2));
