import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { databaseServer, databaseUrl } from "../core/config.ts";
import { connect, type Database, recreateDatabase, withDatabase } from "../core/db/client.ts";
import { migrate } from "../core/db/migrate.ts";
import {
  agreement, answer, disputed, extractDatabase, findNamed, hear, loadExtract, LOOKED_AT, measure, misheard, NAMING_TASK, type Open, pool, readAnswers, readJudgements, readNamed, readQuestions, readSaved,
  readSayings, report, reportHeard, save, slugsOf, takeAnswers, TASK, tell, THIRD, writeExtract, writeJudgements, writeQuestions, writeSheets,
} from "../core/judged/index.ts";
import { type CommandContext, readFlags, run } from "./run.ts";

const USAGE = `npm run judged                         how good the recommendations are, and what got better or worse
npm run judged -- show <question>      one question with all its games
npm run judged -- sayings              the open sentences that are understood otherwise than they are meant
npm run judged -- save                 makes these numbers the ones to compare with, and the limit of npm run verify
npm run judged -- names <folder>       writes down new questions, for somebody to name games for
npm run judged -- sheets <folder>      writes sheets for judges: games for new questions, and results that nobody has judged yet
npm run judged -- take <folder>        stores what the judges wrote, and writes sheets for a third one where two are far apart
npm run judged -- extract --real       writes the extract anew, after new judgements

They measure with the extract of the catalog that is in the repository. --real takes the database that .env names, or GOODPLAY_DATABASE.`;

const flags = readFlags(["real"]);
const isReal = flags.real !== undefined;
const [what = "measure", named = ""] = process.argv.slice(2).filter((one) => !one.startsWith("--"));
/** The numbers of the extract are the limit for everybody. Those of the real catalog change with every new fingerprint. */
const SAVED = isReal ? "real" : "limit";

const COMMANDS: Record<string, (context: CommandContext) => Promise<void>> = {
  measure: async ({ sql, log }) => {
    const saved = readSaved(SAVED);
    for (const line of report(await measure(sql, readQuestions(), readJudgements()), saved)) log(line);
    for (const line of reportHeard(await hear(sql, readSayings()), saved)) log(line);
  },
  show: async ({ sql, log }) => {
    const question = readQuestions().find(({ id }) => id === named);
    if (!question) throw new Error(`There is no question ${named}. They stand in core/judged/lists/questions.tsv.`);
    const [measured] = await measure(sql, [question], readJudgements());
    if (measured) for (const line of tell(measured)) log(line);
  },
  sayings: async ({ sql, log }) => {
    for (const line of misheard(await hear(sql, readSayings()))) log(line);
  },
  save: async ({ sql, log }) => {
    const [{ games }] = await sql<[{ games: number }]>`select count(*)::int as games from fingerprints`;
    save(SAVED, await measure(sql, readQuestions(), readJudgements()), await hear(sql, readSayings()), games);
    log(`Saved in core/judged/lists/${SAVED}.json`);
  },
  names: async ({ sql, log }) => {
    const judged = new Set(readJudgements().map(({ question }) => question));
    writeTask(named, NAMING_TASK);
    log(`Wrote task.txt and ${(await writeQuestions(sql, named, readQuestions().filter(({ id }) => !judged.has(id)))).join(", ")}`);
  },
  sheets: async ({ sql, log }) => {
    writeTask(named, TASK);
    const open = await unjudged(sql, readNamed(named), log);
    const files = await writeSheets(sql, named, open);
    log(`${open.reduce((sum, { games }) => sum + games.length, 0)} games for ${open.filter(({ games }) => games.length > 0).length} questions: task.txt${files.map((file) => `, ${file}`).join("")}`);
  },
  take: async ({ sql, log }) => {
    const { answers, problems } = readAnswers(named);
    if (problems.length > 0) throw new Error(`Nothing was stored:\n${problems.join("\n")}`);
    const judgements = await takeAnswers(sql, readJudgements(), answers);
    writeJudgements(judgements);
    const { both, same, close, beyondChance } = agreement(judgements);
    log(`${judgements.length} judgements. Of ${both} games that two judges knew, ${percent(same)} got the same grade and ${percent(close)} at most one apart. Agreement beyond chance: ${beyondChance.toFixed(2)}`);
    const open = await disputed(sql, readQuestions(), judgements);
    if (open.every(({ games }) => games.length === 0)) return;
    const third = join(named, "third");
    writeTask(third, TASK);
    log(`Far apart, for a third judge: ${(await writeSheets(sql, third, open, [THIRD])).map((file) => `third/${file}`).join(", ")}`);
  },
  extract: async ({ sql, log }) => {
    if (!isReal) throw new Error("The extract comes from the real catalog: add --real, and name that database.");
    const { games, bytes } = await writeExtract(sql, readQuestions(), readJudgements());
    log(`Wrote ${games} fingerprints into core/judged/lists/extract.json.br, ${(bytes / 1e6).toFixed(1)} MB. Now: npm run judged -- save`);
  },
};
/** These need nothing more to be told. */
const ALONE = new Set(["measure", "sayings", "save", "extract"]);

function writeTask(folder: string, task: string): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "task.txt"), `${task}\n`);
}

/** New questions get what several ways bring up. For the others only what is shown today and has no judgement yet. */
async function unjudged(sql: Database, byHeart: Map<string, string[]>, log: (line: string) => void): Promise<Open[]> {
  const judged = Map.groupBy(readJudgements(), ({ question }) => question);
  const open: Open[] = [];
  let [asked, lost] = [0, 0];
  for (const question of readQuestions()) {
    const before = new Set(judged.get(question.id)?.map(({ slug }) => slug));
    const texts = byHeart.get(question.id) ?? [];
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
    const slug = slugs.get(id);
    return slug !== undefined && !seen.has(slug) && seen.add(slug);
  });
}

const percent = (share: number) => `${Math.round(100 * share)}%`;

/** The extract in a database of its own, which is filled the first time and stays. */
async function openExtract(): Promise<string> {
  const name = extractDatabase();
  const admin = connect(databaseServer(), { max: 1 });
  try {
    const [has] = await admin`select from pg_database where datname = ${name}`;
    if (!has) {
      // It gets its name when it is full, so that nobody measures with half of it.
      const filling = `${name}_filling`;
      const sql = connect(await recreateDatabase(databaseServer(), filling));
      await migrate(sql);
      await loadExtract(sql);
      await sql.end();
      await admin`alter database ${admin(filling)} rename to ${admin(name)}`;
    }
  } finally {
    await admin.end();
  }
  return withDatabase(databaseServer(), name);
}

const command = COMMANDS[what];
if (!command || (!ALONE.has(what) && !named)) {
  console.error(USAGE);
  process.exit(2);
}
await run(command, isReal ? { url: databaseUrl() } : { url: await openExtract(), migrates: true });
