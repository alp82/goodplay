import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { BASE_PATH } from "../core/accounts/index.ts";
import { BEGUN, JUST_PUT_IN, replacedAt, replacedName, STAYS } from "../core/backup/index.ts";
import { databaseUrl, hasSecret, loadEnv, readSecret } from "../core/config.ts";
import { connect } from "../core/db/client.ts";
import { writeBackup } from "../core/fingerprint/backup.ts";
import { readOrigin } from "../core/igdb/store.ts";
import { FORGET_RUNS } from "../core/upkeep/index.ts";
import { log, readFlags } from "./run.ts";

const usage = `npm run online -- <user@server> <domain>

Prepares the database that Coolify runs on that server, takes the catalog of this
computer there, and writes what to paste into Coolify to online/. Everything that
is needed comes through ssh. docs/going-online.md has the steps around it.

  --from=<file>     Take this copy, such as a backup that Coolify has made, and not the catalog of this computer
  --no-accounts     Leave the accounts of this computer at home, with their lists
  --empty           Take none. Upkeep then fetches all games by itself, in about two hours

When there are games on the server already:

  --fingerprints    Take the fingerprints of this computer there. Only what is missing is added, and all else stays
  --replace         Put the copy in their place. What was there stays for a week
  --back            Put back what was replaced, and keep what is there now for a week.
                    When there is more than one, it lists them, and --back=<time> takes one
  --new-passwords   Give the site and upkeep new logins, and end what the old ones have open`;

/** Of what the server says about answers whose game it doesn't have. */
const MOST_LINES = 10;
/** Coolify names the container by itself. What makes it ours is its first database. */
const DATABASE = "goodplay";
/** The copy arrives beside the database that is there, so a broken one changes nothing. */
const NEXT = "goodplay_next";
const OWNER = "goodplay_owner";
const GB = 1024 ** 3;
/** Bytes that have to be free after a copy, for what Postgres writes beside it, building a version, and a week of life. */
const SPARE = 5 * GB;
/** With less than this, Postgres can stop in the middle, and then it doesn't start again until somebody makes room. */
const LEAST = 2 * GB;
/** So many times as big as its file is a catalog in the database. */
const GROWS = 11;
const FOLDER = "online";
const FILES = ["upkeep.env", "site.env"];

const flags = readFlags(["from", "no-accounts", "empty", "replace", "back", "new-passwords", "fingerprints"]);
const is = (name: keyof typeof flags) => flags[name] !== undefined;
const [server = "", domain = "", ...more] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
/** What can't be done together. */
const isMuddled = (is("fingerprints") && Object.keys(flags).length > 1) || [is("from"), is("empty"), is("back"), is("no-accounts")].filter(Boolean).length > 1 || (is("back") && is("replace"));
if (!server || more.length > 0 || server.startsWith("-") || !/^[a-z0-9.-]+\.[a-z]+$/.test(domain) || isMuddled || (flags.from !== undefined && !existsSync(flags.from))) {
  console.log(usage);
  process.exit(2);
}
loadEnv();

const sockets = mkdtempSync(join(tmpdir(), "goodplay-"));
/** One connection for all of it, so that nobody is asked for a password five times. */
const SSH = ["-o", "ControlMaster=auto", "-o", `ControlPath=${sockets}/%C`, "-o", "ControlPersist=60"];

/** Runs a command on the server. What it needs to know comes through its input and never as an argument, because everybody there can read those. */
function there(command: string, input: Readable | string = ""): Promise<string> {
  const child = spawn("ssh", [...SSH, server, command], { stdio: ["pipe", "pipe", "inherit"] });
  let text = "";
  child.stdout.setEncoding("utf8").on("data", (part: string) => (text += part));
  const ended = new Promise<string>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => (code === 0 ? resolve(text.trim()) : reject(new Error("The server didn't do that. Above stands why."))));
  });
  if (typeof input === "string") child.stdin.on("error", () => {}).end(input);
  // Whoever ends first says what is wrong, and that is the server.
  else pipeline(input, child.stdin).catch(() => {});
  return ended;
}

interface Container {
  name: string;
  superuser: string;
}

async function findDatabase(): Promise<Container> {
  const list = await there(`for one in $(docker ps --quiet --filter label=coolify.type=database); do docker inspect --format '{{.Name}}{{range .Config.Env}} {{.}}{{end}}' "$one" | grep -oE '^/[^ ]+| POSTGRES_(DB|USER)=[^ ]+' | tr -d '\\n'; echo; done`);
  const ours = list.split("\n").flatMap((line) => {
    const name = /^\/([\w.-]+)/.exec(line)?.[1];
    const superuser = / POSTGRES_USER=(\w+)/.exec(line)?.[1];
    return name && superuser && / POSTGRES_DB=(\S+?)(?: |$)/.exec(line)?.[1] === DATABASE ? [{ name, superuser }] : [];
  });
  if (ours.length !== 1) throw new Error(`${ours.length === 0 ? "No" : "More than one"} database on that server has "${DATABASE}" as its initial database. Coolify shows that field under "General", and the database has to run.`);
  return ours[0]!;
}

interface Holds {
  games: number;
  accounts: number;
}

interface Replaced extends Holds {
  name: string;
  at: Date;
}

const MADE_UP = "The games in that copy are made up, so nothing was changed. DATABASE_URL in .env says which catalog of this computer is taken.";

const password = () => randomBytes(32).toString("hex");

/** What can be asked of the database there, and as whom. */
function postgresIn({ name, superuser }: Container) {
  const psql = (login: string, database: string, sql: string) => there(`docker exec -i ${name} psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --username ${login} --dbname ${database}`, sql);
  /** Everything about logins and databases. It never looks into one of our tables. */
  const asSuperuser = (sql: string) => psql(superuser, "postgres", sql);
  const asOwner = (sql: string, database = DATABASE) => psql(OWNER, database, sql);
  const count = async (table: string, database: string) => ((await asOwner(`select to_regclass('public.${table}') is not null;`, database)) === "t" ? Number(await asOwner(`select count(*) from public.${table};`, database)) : 0);
  return { name, superuser, asSuperuser, asOwner, holds: async (database: string): Promise<Holds> => ({ games: await count("games", database), accounts: await count("accounts", database) }) };
}
type Postgres = ReturnType<typeof postgresIn>;

async function prepare(postgres: Postgres): Promise<void> {
  await makeLogins(postgres);
  const here = await postgres.holds(DATABASE);
  if (here.games > 0 && !is("replace") && !is("back")) {
    if (is("from")) throw new Error(`There are games on that server already, so nothing was copied. "Rarely" in docs/going-online.md says how another catalog gets in their place.`);
    log("The catalog is on that server already, so nothing was copied.");
    return;
  }
  const replaced = await findReplaced(postgres);
  if (is("back")) {
    const chosen = whichOne(replaced);
    await confirm(`What was replaced on ${told(chosen)}, comes back.\nIn its place are ${amounts(here)} now, and those stay for a week.`);
    // It is no copy of a file, so a migration that it lacks has to keep its tables first.
    log(`It is back. To undo that: --back=${flagFor(await putInPlace(postgres, chosen.name, "null"))}`);
    return;
  }
  const warning = await checkRoom(postgres, replaced);
  if (here.games > 0 || here.accounts > 0 || replaced.length > 0) await confirm([
    `On that server are ${amounts(here)}. Something else takes their place now, and they stay for a week.`,
    ...(replaced.length > 0 ? ["What was replaced before stays for its week, too:", ...replaced.map((one) => `  ${told(one)}`)] : []),
    ...warning,
  ].join("\n"));
  else for (const line of warning) log(line);
  let now: Date;
  try {
    await makeNext(postgres);
    now = await putInPlace(postgres, NEXT, `'${JUST_PUT_IN}'`);
  } catch (error) {
    // Accounts can be in it, and it takes room. When the server is away, upkeep drops it a day later.
    await postgres.asSuperuser(`drop database if exists ${NEXT} with (force);`).catch(() => {});
    throw error;
  }
  const before = replacedName(DATABASE, now);
  // The one that Coolify made has no table at all. Whatever has one stays for its week.
  if ((await postgres.asOwner("select exists (select from pg_class where relnamespace = 'public'::regnamespace);", before)) === "f") await postgres.asSuperuser(`drop database ${before};`);
  else log(`What was there before stays for a week. To have it back: --back=${flagFor(now)}`);
  log(is("empty") ? "The database is ready, and empty." : "The catalog is there.");
}

async function makeLogins({ name, superuser, asSuperuser }: Postgres): Promise<void> {
  const isNew = is("new-passwords") || (await asSuperuser(`select to_regrole('${OWNER}') is null;`)) === "t";
  const passwords = isNew ? { owner: password(), site: password() } : null;
  // Before the server hears them, or nobody would know them when the line breaks in between.
  if (passwords) writeSettings(name, passwords);
  await asSuperuser((passwords ? `\\set owner_password ${passwords.owner}\n\\set site_password ${passwords.site}\n` : "") + readFileSync("ops/coolify/server.sql", "utf8"));
  if ((await asSuperuser("select exists (select from pg_settings where pending_restart);")) === "t") {
    log("The database starts again with its new settings ...");
    await there(`docker restart ${name} >/dev/null && for try in $(seq 60); do docker exec ${name} pg_isready -q -h 127.0.0.1 -U ${superuser} && exit 0; sleep 1; done; exit 1`);
  }
}

/** What was replaced and is still there, the latest first. */
async function findReplaced({ asSuperuser, holds }: Postgres): Promise<Replaced[]> {
  const replaced: Replaced[] = [];
  for (const name of (await asSuperuser("select datname from pg_database order by datname desc;")).split("\n")) {
    const at = replacedAt(DATABASE, name);
    if (at) replaced.push({ name, at, ...(await holds(name)) });
  }
  return replaced;
}

/** The database that takes the place of ours next, with a copy in it or empty. */
async function makeNext({ name, asSuperuser, asOwner }: Postgres): Promise<void> {
  await asSuperuser(`
    set client_min_messages = warning;
    drop database if exists ${NEXT} with (force);
    create database ${NEXT} owner ${OWNER} template template0 encoding 'UTF8' locale_provider builtin builtin_locale 'C.UTF-8' lc_collate 'C' lc_ctype 'C';
    revoke all on database ${NEXT} from public;
    grant connect on database ${NEXT} to goodplay_site;
    comment on database ${NEXT} is '${BEGUN}${new Date().toISOString()}';`);
  if (is("empty")) return;
  log("Copying the catalog. That takes some minutes ...");
  // As the owner and never as the superuser, because a copy can hold commands, and with those rights they could start programs.
  await there(`docker exec -i ${name} pg_restore --username ${OWNER} --dbname ${NEXT} --no-owner --no-privileges --single-transaction`, copy());
  if ((await asOwner("select origin from catalog_origin;", NEXT)) !== "igdb") throw new Error(MADE_UP);
  await asOwner(FORGET_RUNS, NEXT);
  await there(`docker exec ${name} vacuumdb --username ${OWNER} --dbname ${NEXT} --schema public --analyze --quiet`);
}

/** Lets another database take the place of ours, and gives ours a name with the time. Nobody can get in for less than a second. */
async function putInPlace({ asSuperuser, asOwner }: Postgres, other: string, comment: string): Promise<Date> {
  // A restored copy, including --back, must never bring back access that somebody withdrew.
  if (await asOwner("select to_regclass('public.account_clients') is not null;", other) === "t") {
    await asOwner("truncate public.account_batches, public.account_grants, public.account_requests, public.account_clients;", other);
  }
  // By the clock of the server, because upkeep there says when the week is over.
  const now = new Date(await asSuperuser(`select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');`));
  const before = replacedName(DATABASE, now);
  try {
    await asSuperuser(`
      alter database ${DATABASE} allow_connections false;
      select pg_terminate_backend(pid, 5000) from pg_stat_activity where datname = '${DATABASE}' \\g /dev/null
      begin;
      alter database ${DATABASE} rename to ${before};
      alter database ${before} allow_connections true;
      alter database ${other} rename to ${DATABASE};
      comment on database ${DATABASE} is ${comment};
      commit;`);
  } catch (error) {
    // Whichever it is now, people have to get in again. When the server is away, the next run does this.
    await asSuperuser(`alter database ${DATABASE} allow_connections true;`).catch(() => {});
    throw error;
  }
  return now;
}

/**
 * Changes nothing when a copy hardly fits, and says it when it could get tight.
 * Nothing is dropped for that, because only a person knows what can go.
 */
async function checkRoom({ name, asSuperuser }: Postgres, replaced: Replaced[]): Promise<string[]> {
  const biggest = Number(await asSuperuser(`select max(pg_database_size(oid)) from pg_database where datname ~ '^${DATABASE}(_before_[0-9_]+)?$';`));
  const size = Math.max(biggest, is("empty") ? 0 : flags.from ? statSync(flags.from).size * GROWS : sizeAtHome());
  const free = Number(await there(`docker exec ${name} sh -c 'df -Pk "$PGDATA"' | awk 'END { print $4 }'`)) * 1024;
  const numbers = `${gigabytes(free)} GB are free, and a copy takes about ${gigabytes(size)}`;
  if (free - size < LEAST) throw new Error(`The disk of the server is too full, so nothing was changed: ${numbers}. Make room first, for example by deleting old images.`);
  if (free - size >= SPARE) return [];
  const first = replaced.at(-1);
  return [
    `The disk could fill up, and then the site stops: ${numbers}.`,
    ...(first ? [`The oldest of those above goes by itself after ${spoken(new Date(first.at.getTime() + STAYS))}.`] : []),
  ];
}

/** The one that --back names, or the only one. Nobody guesses, because after a wrong file the latest is just that. */
function whichOne(replaced: Replaced[]): Replaced {
  if (replaced.length === 0) throw new Error("Nothing is there to go back to. What was replaced stays for a week.");
  const chosen = flags.back ? replaced.find(({ at }) => flagFor(at) === flags.back) : replaced.length === 1 ? replaced[0] : undefined;
  if (chosen) return chosen;
  throw new Error(`${flags.back ? "That one isn't there" : "There is more than one to go back to"}, so nothing was changed. Choose one:\n${replaced.map((one) => `  --back=${flagFor(one.at)}   ${told(one)}`).join("\n")}`);
}
const flagFor = (at: Date) => at.toISOString().slice(0, 19).replaceAll(":", "-");
const spoken = (at: Date) => `${at.toISOString().slice(0, 16).replace("T", " at ")} UTC`;
const amounts = ({ games, accounts }: Holds) => `${games.toLocaleString("en")} games and ${accounts.toLocaleString("en")} accounts`;
const told = (one: Replaced) => `${spoken(one.at)}, with ${amounts(one)}`;
const gigabytes = (bytes: number) => (bytes / GB).toFixed(1);

/** Typing the domain takes a moment longer than pressing Enter. */
async function confirm(what: string): Promise<void> {
  const answer = await new Promise<string>((resolve) => {
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    lines.once("close", () => resolve(""));
    lines.question(`${what}\nTo go on, type the domain: `, (line) => {
      resolve(line.trim());
      lines.close();
    });
  });
  if (answer !== domain) throw new Error("That isn't the domain, so nothing was changed.");
}

/** Runs a program of Postgres on the catalog of this computer. */
function atHome(program: string, ...options: string[]): string[] {
  const { pathname, username } = new URL(databaseUrl());
  return ["compose", "exec", "-T", "db", program, "--username", username, ...options, pathname.slice(1)];
}

function copy(): Readable {
  if (flags.from) return createReadStream(flags.from);
  const dump = spawn("docker", atHome("pg_dump", "--format=custom", ...(is("no-accounts") ? ["--exclude-table-data=public.account*"] : [])), { stdio: ["ignore", "pipe", "inherit"] });
  // Half a copy has no end that pg_restore would take for one, and then nothing is changed there.
  return dump.stdout;
}

const sizeAtHome = () => Number(spawnSync("docker", atHome("psql", "--no-psqlrc", "--tuples-only", "--no-align", "--command=select pg_database_size(current_database())"), { encoding: "utf8" }).stdout) || 0;

/**
 * Hands the fingerprints of this computer to upkeep there, which adds what is
 * missing. The site looks for new ones every minute by itself.
 */
async function takeFingerprints(): Promise<void> {
  // While a new version comes there are two for some minutes. Both have the same database, and the newest stays.
  const [upkeep] = (await there(`for one in $(docker ps --quiet --filter health=healthy); do docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$one" | grep -qx GOODPLAY_PART=upkeep && echo "$one"; done; true`)).split("\n");
  if (!upkeep || !/^\w+$/.test(upkeep)) throw new Error("Upkeep doesn't run on that server, or isn't well. Coolify says why.");
  const path = join(sockets, "fingerprints.jsonl.gz");
  const sql = connect(databaseUrl(), { max: 1 });
  try {
    if ((await readOrigin(sql)) !== "igdb") throw new Error(MADE_UP);
    log(`Taking ${(await writeBackup(sql, path)).answers.toLocaleString("en")} answers there. That takes a minute or two ...`);
  } finally {
    await sql.end();
  }
  const said = await there(`docker exec -i ${upkeep} sh -c 'file=/tmp/fingerprints-$$.gz; cat > $file; node cli/fingerprint.ts restore $file 2>&1; rm -f $file'`, createReadStream(path));
  const lines = said.split("\n");
  console.log(lines.slice(0, MOST_LINES).join("\n"));
  if (lines.length > MOST_LINES) console.log(`... and ${lines.length - MOST_LINES} more`);
  if (!said.includes(" Added ")) throw new Error("Nothing was added. Above stands why.");
  log("The site shows them within a minute or two.");
}

/** Puts what is known into the two texts for Coolify. What somebody has filled in there before stays. */
function writeSettings(host: string, passwords: { owner: string; site: string }): void {
  mkdirSync(FOLDER, { recursive: true, mode: 0o700 });
  const address = (login: string, secret: string) => `postgres://${login}:${secret}@${host}:5432/${DATABASE}`;
  fill("upkeep.env", { DATABASE_URL: address(OWNER, passwords.owner) });
  fill("site.env", { DATABASE_URL: address("goodplay_site", passwords.site), GOODPLAY_URL: `https://${domain}` });
}

function fill(file: string, known: Record<string, string>): void {
  const path = join(FOLDER, file);
  const before = new Map(existsSync(path) ? [...readFileSync(path, "utf8").matchAll(/^(\w+)=(.+)$/gm)].map(([, name = "", value = ""]) => [name, value]) : []);
  const text = readFileSync(join("ops/coolify", file), "utf8").replace(/^(\w+)=$/gm, (line, name: string) => {
    // Enable imports in Coolify only after a day under the lower upkeep limit.
    if (name === "STEAM_WEB_API_KEY" || name === "YOUTUBE_API_KEY") return line;
    if (known[name]) return `${line}${known[name]}`;
    if (before.has(name)) return `${line}${before.get(name)}`;
    if (name === "GOODPLAY_SECRET") return `${line}${password()}`;
    return hasSecret(name) ? `${line}${quoted(readSecret(name))}` : line;
  });
  writeFileSync(path, text, { mode: 0o600 });
}
const quoted = (value: string) => (/[\s#"']/.test(value) ? (value.includes('"') ? `'${value}'` : `"${value}"`) : value);

async function online(): Promise<void> {
  const container = await findDatabase();
  log(`The database is ${container.name}.`);
  await prepare(postgresIn(container));
  if (is("new-passwords")) console.log(`\nNext: ${FOLDER}/upkeep.env and ${FOLDER}/site.env have the new passwords. In Coolify replace only the line DATABASE_URL.`);
  else if (FILES.every((file) => existsSync(join(FOLDER, file)))) {
    console.log(`
Next, in Coolify (docs/going-online.md):
  ${FOLDER}/upkeep.env and ${FOLDER}/site.env   Paste each into its application, then delete both files. What is empty stays off
  https://${domain}${BASE_PATH}/callback/google    The address that Google asks for
  https://${domain}${BASE_PATH}/callback/discord   The address that Discord asks for

Upkeep there has this computer's keys for IGDB. As soon as it runs, stop the one here: they share one limit.`);
  } else console.log(`\nThe passwords are in Coolify, and here nobody has them any more. If they are missing there, --new-passwords makes new ones.`);
}

try {
  await (is("fingerprints") ? takeFingerprints() : online());
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  spawnSync("ssh", [...SSH, "-O", "exit", server], { stdio: "ignore" });
  rmSync(sockets, { recursive: true, force: true });
}
