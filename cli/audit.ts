import { gotWorse, isOverLimit, keepAudit, type Line, runAudit } from "../core/audit/audit.ts";
import { readFlags, run } from "./run.ts";

const flags = readFlags(["all", "dry"]);
/** So many examples of what got worse are shown without being asked for. */
const EXAMPLES = 5;

await run(async ({ sql, log }) => {
  const [origin] = await sql<{ origin: string }[]>`select origin from catalog_origin`;
  if (origin?.origin !== "igdb") {
    log("The audit looks for real games, and this database has none. Import them with: npm run import");
    return 1;
  }
  const at = new Date();
  const audit = await runAudit(sql, at);
  const { lines, comparedWith } = audit;
  const number = (value: number | null) => (value === null ? "" : value.toLocaleString("en")).padStart(8);
  console.log(`${"".padEnd(46)}${"now".padStart(8)}${"before".padStart(9)}${"at most".padStart(9)}`);
  for (const line of lines) {
    const mark = isOverLimit(line) ? "  too many" : gotWorse(line) ? "  worse" : line.before !== null && line.count < line.before ? "  better" : "";
    const says = line.of === null ? line.says : `${line.says}, of ${line.of.toLocaleString("en")}`;
    console.log(`${says.padEnd(46)}${number(line.count)} ${number(line.before)} ${number(line.most)}${mark}`);
    if (flags.all !== undefined || isOverLimit(line) || gotWorse(line)) show(line);
  }
  const [over, worse] = [lines.filter(isOverLimit), lines.filter(gotWorse)];
  if (flags.dry === undefined) await keepAudit(sql, audit, at);
  log(comparedWith === null ? "This is the first run, so there is nothing to compare it with." : `Compared with the run of ${comparedWith.toISOString().slice(0, 16).replace("T", " ")}: ${worse.length === 0 ? "nothing got worse." : `${worse.length} got worse.`}`);
  log(over.length === 0 ? "The catalog holds." : `Too many: ${over.map(({ key }) => key).join(", ")}.`);
  return over.length === 0 ? 0 : 1;
});

function show({ examples }: Line): void {
  for (const { what, why } of flags.all === undefined ? examples.slice(0, EXAMPLES) : examples) console.log(`    ${what}${why && `: ${why}`}`);
}
