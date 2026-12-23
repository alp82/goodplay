import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { databaseUrl } from "../core/config.ts";
import type { Database } from "../core/db/client.ts";
import {
  agreement, answer, disputed, findNamed, LOOKED_AT, measure, NAMING_TASK, type Open, pool, readAnswers, readJudgements, readNamed, readQuestions, readSaved, report, slugsOf, takeAnswers, TASK, tell, THIRD,
  writeExtract, writeJudgements, writeQuestions, writeSheets,
} from "../core/judged/index.ts";
import { type CommandContext, run } from "./run.ts";

const USAGE = `npm run judged                      how good the recommendations are, and what got better or worse
npm run judged -- show <question>   one question with all its games
npm run judged -- names <folder>    writes down questions without judgements, for somebody to name games for
npm run judged -- sheets <folder>   writes sheets for judges: new questions with the games of several ways, and results that nobody has judged yet
npm run judged -- take <folder>     stores what the judges wrote, and writes sheets for a third one where two are far apart`;

const [what = "measure", folder = ""] = process.argv.slice(2);

const COMMANDS: Record<string, (context: CommandContext) => Promise<void>> = {
  measure: async ({ sql, log }) => {
    for (const line of report(await measure(sql, readQuestions(), readJudgements()), readSaved("saved"))) log(line);
  },
  show: async ({ sql, log }) => {
    const question = readQuestions().find(({ id }) => id === folder);
    if (!question) throw new Error(`There is no question ${folder}. They stand in core/judged/lists/questions.tsv.`);
    const [measured] = await measure(sql, [question], readJudgements());
    for (const line of tell(measured!)) log(line);
  },
  extract: async ({ sql, log }) => {
    const { games, bytes } = await writeExtract(sql, readQuestions(), readJudgements());
    log(`Wrote ${games} fingerprints into core/judged/lists/extract.json.br, ${(bytes / 1e6).toFixed(1)} MB`);
  },
  names: async ({ sql, log }) => {
    const judged = new Set(readJudgements().map(({ question }) => question));
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "task.txt"), `${NAMING_TASK}\n`);
    log(`Wrote task.txt and ${(await writeQuestions(sql, folder, readQuestions().filter(({ id }) => !judged.has(id)))).join(", ")}`);
  },
  sheets: async ({ sql, log }) => {
    mkdirSync(folder, { recursive: true });
    const open = await unjudged(sql, readNamed(folder), log);
    writeFileSync(join(folder, "task.txt"), `${TASK}\n`);
    const files = await writeSheets(sql, folder, open);
    log(`${open.reduce((sum, { games }) => sum + games.length, 0)} games for ${open.filter(({ games }) => games.length > 0).length} questions: task.txt and ${files.join(", ")}`);
  },
  take: async ({ sql, log }) => {
    const { answers, problems } = readAnswers(folder);
    if (problems.length > 0) throw new Error(`Nothing was stored:\n${problems.join("\n")}`);
    const judgements = await takeAnswers(sql, readJudgements(), answers);
    writeJudgements(judgements);
    const { both, same, close, beyondChance } = agreement(judgements);
    log(`${judgements.length} judgements. Of ${both} games that two judges knew, ${percent(same)} got the same grade and ${percent(close)} at most one apart. Agreement beyond chance: ${beyondChance.toFixed(2)}`);
    const open = await disputed(sql, readQuestions(), judgements);
    if (open.every(({ games }) => games.length === 0)) return;
    const third = join(folder, "third");
    mkdirSync(third, { recursive: true });
    writeFileSync(join(third, "task.txt"), `${TASK}\n`);
    log(`Far apart, for a third judge: ${(await writeSheets(sql, third, open, [THIRD])).map((file) => `third/${file}`).join(", ")}`);
  },
};

/** New questions get what several ways bring up. For the others only what is shown today and has no judgement yet. */
async function unjudged(sql: Database, named: Map<string, string[]>, log: (line: string) => void): Promise<Open[]> {
  const judged = Map.groupBy(readJudgements(), ({ question }) => question);
  const open: Open[] = [];
  let [asked, lost] = [0, 0];
  for (const question of readQuestions()) {
    const before = new Set(judged.get(question.id)?.map(({ slug }) => slug));
    const texts = named.get(question.id) ?? [];
    const found: number[] = [];
    for (const text of texts) {
      const game = await findNamed(sql, text);
      if (game) found.push(game.id);
    }
    asked += texts.length;
    lost += texts.length - found.length;
    const ids = before.size === 0 ? [...(await pool(sql, question, found))] : (await answer(sql, question)).games.slice(0, LOOKED_AT);
    open.push({ question, games: await withoutJudged(sql, ids, before) });
  }
  if (asked > 0) log(`${lost} of ${asked} named games aren't in the catalog under this name and year`);
  return open;
}

/** Each game once: a port and its original are one answer. */
async function withoutJudged(sql: Database, ids: number[], before: Set<string>): Promise<number[]> {
  const slugs = await slugsOf(sql, ids);
  const seen = new Set(before);
  return ids.filter((id) => {
    const slug = slugs.get(id)!;
    return !seen.has(slug) && seen.add(slug);
  });
}

const percent = (share: number) => `${Math.round(100 * share)}%`;

/** These need nothing more to be told. */
const ALONE = new Set(["measure", "save", "extract"]);
const command = COMMANDS[what];
if (!command || (!ALONE.has(what) && !folder)) {
  console.error(USAGE);
  process.exit(2);
}
await run(command, { url: databaseUrl() });
