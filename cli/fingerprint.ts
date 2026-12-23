import { readFile } from "node:fs/promises";
import type { TraitValue } from "../core/fingerprint/answer.ts";
import { restoreBackup, writeBackup } from "../core/fingerprint/backup.ts";
import { type Costs, describeLimits } from "../core/fingerprint/calls.ts";
import { checkDefinition, describeList } from "../core/fingerprint/definition.ts";
import { handIn } from "../core/fingerprint/hand-in.ts";
import { readList } from "../core/fingerprint/lists.ts";
import { lineUpMissing, missingFingerprints } from "../core/fingerprint/missing.ts";
import { type Progress, readProgress } from "../core/fingerprint/progress.ts";
import { type Opinions, settleAll } from "../core/fingerprint/settle.ts";
import { startList } from "../core/fingerprint/start.ts";
import { checkWriter, describeGames, takeGames } from "../core/fingerprint/work.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

/** Exit codes of `next`, for a script that keeps writers busy. */
const NOTHING_LEFT = 3;
const ASK_LATER = 4;

const usage = `For a writer:
  node cli/fingerprint.ts list                                    The traits, and how to answer
  node cli/fingerprint.ts next --writer=<name> [--count=5]        The next games to judge
  node cli/fingerprint.ts submit <answers.json> --writer=<name>   Hand in one or many games

For whoever runs it:
  node cli/fingerprint.ts check <definition.json>                 Look for mistakes in a list, without the database
  node cli/fingerprint.ts start <definition.json> --games=5000 [--twice=500]
                                                                  Put a list in place and line up the best known games,
                                                                  the first of them for two writers each
  node cli/fingerprint.ts status [--words=10]                     Done, in work, refused, speed, time left, careless writers,
                                                                  and the choices that writers miss most in the list
  node cli/fingerprint.ts missing [--games=5000] [--count=20] [--line-up]
                                                                  The best known games that lack a fingerprint or have an
                                                                  outdated one. --line-up gives them to the next writers
  node cli/fingerprint.ts settle [--traits=20]                    Make one fingerprint of several answers again, and show
                                                                  the traits that writers disagree about most
  node cli/fingerprint.ts backup [file.gz]                        All lists and answers in one compressed file
  node cli/fingerprint.ts restore <file.gz>                       Add what is missing from a backup

list, next, status, missing and settle take --version=<version> for another list than the one started last.`;

const [action = "", file] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));

const actions: Record<string, () => Promise<void>> = { check, start, list, next, submit, status, missing: showMissing, settle, backup, restore };
if (!Object.hasOwn(actions, action)) stop(usage);
await actions[action]!();

async function check(): Promise<void> {
  readFlags([]);
  const { list: checked, problems, notes } = checkDefinition(await readJson());
  for (const line of [...problems, ...notes.map((note) => `Note: ${note}`)]) console.log(line);
  if (!checked) stop(`${problems.length} mistakes.`, 1);
  const kinds = Map.groupBy(checked.traits.values(), (trait) => trait.kind);
  console.log(`Version ${checked.version} is fine: ${checked.groups.length} groups, ${checked.traits.size} traits (${[...kinds].map(([kind, traits]) => `${traits.length} ${kind}`).join(", ")}).`);
}

async function start(): Promise<void> {
  const flags = readFlags(["games", "twice"]);
  const games = wholeNumber("games", flags.games) ?? stop("Say how many games are wanted, such as --games=5000.");
  const twice = wholeNumber("twice", flags.twice) ?? 0;
  const definition = await readJson();
  await run(async ({ sql, log }) => {
    const { version, queued, notes } = await startList(sql, definition, { games, twice });
    for (const note of notes) log(`Note: ${note}`);
    log(`Version ${version} is in place with ${queued} games${twice > 0 ? `, the first ${Math.min(twice, queued)} for two writers each` : ""}.`);
  });
}

async function list(): Promise<void> {
  const { version } = readFlags(["version"]);
  await run(async ({ sql }) => console.log(describeList(await readList(sql, version))));
}

async function next(): Promise<void> {
  const flags = readFlags(["writer", "count", "version", "keep-minutes"]);
  const count = wholeNumber("count", flags.count) ?? 5;
  const keepMinutes = wholeNumber("keep-minutes", flags["keep-minutes"]);
  await run(async ({ sql }) => {
    const writer = checkWriter(flags.writer);
    const work = await takeGames(sql, {
      writer, count,
      ...(flags.version === undefined ? {} : { version: flags.version }), ...(keepMinutes === undefined ? {} : { keepMinutes }),
    });
    if (work.games.length > 0) {
      console.log(`# ${work.games.length} games for ${writer}, version ${work.version}. Hand them in by ${clock(work.dueAt)}.\n\n${describeGames(work.games)}`);
      return 0;
    }
    if (work.next) {
      console.log(`Nothing for you right now. ${work.next.inOtherHands} games are with other writers. Ask again at ${clock(work.next.freeAt)}, when the first of them comes free.`);
      return ASK_LATER;
    }
    console.log("Nothing is left for you. You are done.");
    return NOTHING_LEFT;
  });
}

async function submit(): Promise<void> {
  const flags = readFlags(["writer"]);
  const text = await readText();
  await run(async ({ sql }) => {
    const results = await handIn(sql, { writer: checkWriter(flags.writer), text });
    const count = (result: string) => results.filter((entry) => entry.result === result).length;
    for (const { subject, result, problems, leftOut } of results) {
      if (leftOut.length > 0) console.log(`Stored without some choices: ${subject}\n${leftOut.map((words) => `  - ${words}`).join("\n")}`);
      if (result === "refused") console.log(`Refused: ${subject}\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
    }
    console.log(`${count("stored")} stored, ${count("already there")} already there, ${count("refused")} refused.`);
    if (count("refused") > 0) throw new Error("Correct only the refused ones and hand them in again.");
  });
}

async function status(): Promise<void> {
  const flags = readFlags(["version", "words"]);
  const words = wholeNumber("words", flags.words);
  await run(async ({ sql }) => printProgress(await readProgress(sql, {
    ...(flags.version === undefined ? {} : { version: flags.version }), ...(words === undefined ? {} : { words }),
  })));
}

async function showMissing(): Promise<void> {
  const flags = readFlags(["version", "games", "count", "line-up"]);
  const games = wholeNumber("games", flags.games);
  const count = wholeNumber("count", flags.count) ?? 20;
  await run(async ({ sql }) => {
    const { version, among, missing } = await missingFingerprints(sql, { ...(flags.version === undefined ? {} : { version: flags.version }), ...(games === undefined ? {} : { games }) });
    const left = missing.filter(({ linedUp }) => !linedUp);
    const kinds = [...Map.groupBy(left, ({ why }) => why)].map(([why, some]) => `${number(some.length)} ${why}`).join(", ");
    console.log(`Version ${version}: ${number(missing.length)} of the best known ${number(among)} games lack one. ${number(missing.length - left.length)} of them are lined up for the writers, and ${number(left.length)} are not${kinds ? ` (${kinds})` : ""}.`);
    const first = left.slice(0, count);
    for (const { id, name, position, why } of first) console.log(`${number(position).padStart(8)}  ${id} ${name}${why === "new" ? "" : `, ${why}`}`);
    if (first.length === 0) return;
    if (flags["line-up"] === undefined) return console.log(`Line up these ${number(first.length)} with --line-up. More of them with --count=500.`);
    await lineUpMissing(sql, version, first);
    console.log(`${number(first.length)} games are lined up. Writers take them the next time they ask for work.`);
  });
}

async function settle(): Promise<void> {
  const flags = readFlags(["version", "traits"]);
  const shown = wholeNumber("traits", flags.traits) ?? 20;
  await run(async ({ sql }) => printOpinions(await settleAll(sql, flags.version === undefined ? {} : { version: flags.version }), shown));
}

async function backup(): Promise<void> {
  readFlags([]);
  const path = file ?? `backups/fingerprints-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.jsonl.gz`;
  await run(async ({ sql, log }) => {
    const { lists, answers } = await writeBackup(sql, path);
    log(`${number(answers)} answers and ${lists} lists are in ${path}.`);
  });
}

async function restore(): Promise<void> {
  readFlags([]);
  if (!file) return stop(usage);
  await run(async ({ sql, log }) => {
    const { lists, answers, alreadyThere, missing } = await restoreBackup(sql, file);
    log(`Added ${number(answers)} answers and ${lists} lists. ${number(alreadyThere)} answers were there already.`);
    if (missing.length > 0) throw new Error(`${missing.length} answers are about games that this catalog doesn't have:\n${missing.join("\n")}`);
  });
}

function printOpinions({ version, compared, disputed, traits }: Opinions, shown: number): void {
  console.log(`Version ${version}
${number(compared)} games have several answers. ${number(disputed.waiting)} clash and wait for a third writer, and ${number(disputed.decided)} have been decided by one.`);
  if (traits.length === 0) return;
  console.log(`\nThe traits that writers disagree about most, in the games where one of them found it:\n${"Trait".padEnd(34)}${["apart", "games", "unknown"].map((title) => title.padStart(9)).join("")}  Widest gap`);
  for (const { address, average, games, unknown, widest } of traits.slice(0, shown)) {
    const cells = [percent(average), number(games), percent(unknown)].map((cell) => cell.padStart(9)).join("");
    console.log(`${address.padEnd(34)}${cells}  ${widest.values.map(say).join(" / ")} for ${widest.game}`);
  }
  console.log(`\n"apart" is how far two answers are from each other: 100% is 0 against 10, or a flag that only one of them sees.`);
}

function say(value: TraitValue | null): string {
  if (value === null) return "nothing";
  return Array.isArray(value) ? value.join("+") : value === true ? "yes" : String(value);
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function printProgress({ version, games, answers, rank, costs, perHour, endsAt, writers, warnings, leftOut }: Progress): void {
  const left = games.wanted - games.done;
  const share = games.wanted > 0 ? Math.floor((games.done / games.wanted) * 100) : 100;
  console.log(`Version ${version}
Done      ${number(games.done)} of ${number(games.wanted)} games (${share}%), ${number(games.barelyKnown)} of them barely known
Rank      ${rank.reached === 0 ? "nothing yet" : `${number(rank.reached)} is the least known game with an answer, and ${number(rank.openBefore)} before it have none`}
In work   ${number(games.inWork)}
Refused   ${number(games.refused)} not corrected yet
Clashing  ${number(games.forThirdWriter)} wait for a third writer
Answers   ${number(answers.given)} of ${number(answers.wanted)}
Speed     ${perHour === null ? "too few answers in the last hour to tell" : `${number(Math.round(perHour))} answers an hour`}
Left      ${number(left)} ${left === 1 ? "game" : "games"}${games.done === games.wanted ? "" : `, ${endsAt === null ? "for an unknown time" : `${duration(endsAt)}, until ${endsAt.toString().slice(0, 21)}`}`}`);
  printCosts(costs, answers.wanted - answers.given);
  if (writers.length === 0) return;
  console.log(`\n${"Writer".padEnd(20)}${["answers", "last hour", "in hand", "refused", "last seen"].map((title) => title.padStart(11)).join("")}`);
  for (const writer of writers) {
    const cells = [number(writer.answers), number(writer.lastHour), number(writer.inHand), number(writer.refused), clock(writer.lastSeen)];
    console.log(`${writer.writer.padEnd(20)}${cells.map((cell) => cell.padStart(11)).join("")}`);
  }
  if (warnings.length > 0) console.log(`\nLook at the answers of these writers:\n${warnings.map(({ writer, reason }) => `  ${writer}: ${reason}`).join("\n")}`);
  if (leftOut.length > 0) console.log(`\nChoices that the list lacks, left out of the answers:\n${leftOut.map(({ address, word, games: times }) => `  ${address} "${word}": ${number(times)} ${times === 1 ? "game" : "games"}`).join("\n")}`);
}

/** What decides about the effort for the games that are left. */
function printCosts({ efforts, account }: Costs, left: number): void {
  if (efforts.length === 0) return;
  console.log(`\n${"Effort".padEnd(10)}${["answers", "tokens each", "latest 200", "seconds", "calls each", "week/1,000", "week/rest"].map((title) => title.padStart(12)).join("")}`);
  for (const { effort, answers, calls, tokens, latestTokens, seconds, weekPoints } of efforts) {
    const week = (games: number) => (weekPoints === null ? "?" : `${((weekPoints * games) / 1000).toFixed(1)}%`);
    const cells = [number(answers), number(tokens), number(latestTokens), number(seconds), (calls / answers).toFixed(2), week(1000), week(left)];
    console.log(`${effort.padEnd(10)}${cells.map((cell) => cell.padStart(12)).join("")}`);
  }
  console.log(`"week" is how much of the week's limit 1,000 games like the latest take, and all that are left. Others use the account too, so it is at most that.`);
  if (account) console.log(`Account ${account.number} had used ${describeLimits(account.limits)} at ${clock(account.at)}.`);
}

function number(value: number): string {
  return value.toLocaleString("en");
}

function clock(date: Date): string {
  return date.toTimeString().slice(0, 5);
}

function duration(until: Date): string {
  const minutes = Math.max(Math.round((until.getTime() - Date.now()) / 60_000), 1);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

async function readText(): Promise<string> {
  if (!file) stop(usage);
  try {
    return await readFile(file, "utf8");
  } catch {
    return stop(`${file} can't be read.`, 1);
  }
}

async function readJson(): Promise<unknown> {
  const text = await readText();
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    return stop(`${file} is not valid JSON: ${(error as Error).message}`, 1);
  }
}

function stop(message: string, code = 2): never {
  console.error(message);
  process.exit(code);
}
