import { readFile } from "node:fs/promises";
import { checkDefinition, describeList } from "../core/fingerprint/definition.ts";
import { handIn } from "../core/fingerprint/hand-in.ts";
import { readList, startList } from "../core/fingerprint/lists.ts";
import { type Progress, readProgress } from "../core/fingerprint/progress.ts";
import { checkWriter, describeGames, takeGames } from "../core/fingerprint/work.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

const usage = `For a writer:
  node cli/fingerprint.ts list                                    The traits, and how to answer
  node cli/fingerprint.ts next --writer=<name> [--count=5]        The next games to judge
  node cli/fingerprint.ts submit <answers.json> --writer=<name>   Hand in one or many games

For whoever runs it:
  node cli/fingerprint.ts check <definition.json>                 Look for mistakes in a list, without the database
  node cli/fingerprint.ts start <definition.json> --games=5000 [--twice=500]
                                                                  Put a list in place and line up the best known games,
                                                                  the first of them for two writers each
  node cli/fingerprint.ts status                                  Done, in work, refused, speed and time left

list, next and status take --version=<version> for another list than the one started last.`;

const [action = "", file] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));

const actions: Record<string, () => Promise<void>> = { check, start, list, next, submit, status };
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
    } else if (work.next) {
      console.log(`Nothing for you right now. ${work.next.inOtherHands} games are with other writers. Ask again at ${clock(work.next.freeAt)}, when the first of them comes free.`);
    } else console.log("Nothing is left for you. You are done.");
  });
}

async function submit(): Promise<void> {
  const flags = readFlags(["writer"]);
  const text = await readText();
  await run(async ({ sql }) => {
    const results = await handIn(sql, { writer: checkWriter(flags.writer), text });
    const count = (result: string) => results.filter((entry) => entry.result === result).length;
    for (const { subject, result, problems } of results) {
      if (result === "refused") console.log(`Refused: ${subject}\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
    }
    console.log(`${count("stored")} stored, ${count("already there")} already there, ${count("refused")} refused.`);
    if (count("refused") > 0) throw new Error("Correct only the refused ones and hand them in again.");
  });
}

async function status(): Promise<void> {
  const flags = readFlags(["version"]);
  await run(async ({ sql }) => printProgress(await readProgress(sql, flags.version === undefined ? {} : { version: flags.version })));
}

function printProgress({ version, games, answers, perHour, endsAt, writers }: Progress): void {
  const share = games.wanted > 0 ? Math.floor((games.done / games.wanted) * 100) : 100;
  console.log(`Version ${version}
Done      ${number(games.done)} of ${number(games.wanted)} games (${share}%), ${number(games.barelyKnown)} of them barely known
In work   ${number(games.inWork)}
Refused   ${number(games.refused)} not corrected yet
Answers   ${number(answers.given)} of ${number(answers.wanted)}
Speed     ${perHour === null ? "too few answers in the last hour to tell" : `${number(Math.round(perHour))} answers an hour`}
Left      ${games.done === games.wanted ? "nothing" : endsAt === null ? "unknown" : `${duration(endsAt)}, until ${endsAt.toString().slice(0, 21)}`}`);
  if (writers.length === 0) return;
  console.log(`\n${"Writer".padEnd(20)}${["answers", "last hour", "in hand", "refused", "last seen"].map((title) => title.padStart(11)).join("")}`);
  for (const writer of writers) {
    const cells = [number(writer.answers), number(writer.lastHour), number(writer.inHand), number(writer.refused), clock(writer.lastSeen)];
    console.log(`${writer.writer.padEnd(20)}${cells.map((cell) => cell.padStart(11)).join("")}`);
  }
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
