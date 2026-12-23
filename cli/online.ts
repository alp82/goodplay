import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { BASE_PATH } from "../core/accounts/index.ts";
import { JUST_PUT_IN, REPLACED } from "../core/backup/index.ts";
import { databaseUrl, hasSecret, loadEnv, readSecret } from "../core/config.ts";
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

  --replace         Put the copy in their place. What was there stays for a week
  --back            Put back what was there before, and keep what is there now for a week
  --new-passwords   Give the site and upkeep new logins, and end what the old ones have open`;

/** Coolify names the container by itself. What makes it ours is its first database. */
const DATABASE = "goodplay";
/** The copy arrives beside the database that is there, so a broken one changes nothing. */
const NEXT = "goodplay_next";
const BEFORE = "goodplay_before";
const OWNER = "goodplay_owner";
const FOLDER = "online";
const FILES = ["upkeep.env", "site.env"];

const flags = readFlags(["from", "no-accounts", "empty", "replace", "back", "new-passwords"]);
const is = (name: keyof typeof flags) => flags[name] !== undefined;
const [server = "", domain = "", ...more] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
/** What can't be done together. */
const isMuddled = [is("from"), is("empty"), is("back"), is("no-accounts")].filter(Boolean).length > 1 || (is("back") && is("replace"));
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

const password = () => randomBytes(32).toString("hex");

async function prepare({ name, superuser }: Container): Promise<void> {
  const psql = (login: string, database: string, sql: string) => there(`docker exec -i ${name} psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --username ${login} --dbname ${database}`, sql);
  /** Everything about logins and databases. It never looks into one of our tables. */
  const asSuperuser = (sql: string) => psql(superuser, "postgres", sql);
  const asOwner = (sql: string, database = DATABASE) => psql(OWNER, database, sql);

  const isNew = is("new-passwords") || (await asSuperuser(`select to_regrole('${OWNER}') is null;`)) === "t";
  const passwords = isNew ? { owner: password(), site: password() } : null;
  // Before the server hears them, or nobody would know them when the line breaks in between.
  if (passwords) writeSettings(name, passwords);
  await asSuperuser((passwords ? `\\set owner_password ${passwords.owner}\n\\set site_password ${passwords.site}\n` : "") + readFileSync("ops/coolify/server.sql", "utf8"));
  if ((await asSuperuser("select exists (select from pg_settings where pending_restart);")) === "t") {
    log("The database starts again with its new settings ...");
    await there(`docker restart ${name} >/dev/null && for try in $(seq 60); do docker exec ${name} pg_isready -q -h 127.0.0.1 -U ${superuser} && exit 0; sleep 1; done; exit 1`);
  }

  const has = async (table: string) => ((await asOwner(`select to_regclass('public.${table}') is not null;`)) === "t" ? Number(await asOwner(`select count(*) from public.${table};`)) : 0);
  const games = await has("games");
  if (games > 0 && !is("replace") && !is("back")) {
    if (is("from")) throw new Error(`There are games on that server already, so nothing was copied. "Afterwards" in docs/going-online.md says how another catalog gets in their place.`);
    log("The catalog is on that server already, so nothing was copied.");
    return;
  }
  if (games > 0) await confirm(`On that server are ${games.toLocaleString("en")} games and ${(await has("accounts")).toLocaleString("en")} accounts.`);

  /** Lets another database take the place of ours. The time in which nobody can get in is less than a second. */
  const putInPlace = async (other: string) => {
    try {
      await asSuperuser(`
        set client_min_messages = warning;
        ${other === BEFORE ? "" : `drop database if exists ${BEFORE} with (force);`}
        alter database ${DATABASE} allow_connections false;
        select pg_terminate_backend(pid, 5000) from pg_stat_activity where datname = '${DATABASE}' \\g /dev/null
        begin;
        alter database ${DATABASE} rename to goodplay_aside;
        alter database ${other} rename to ${DATABASE};
        alter database goodplay_aside rename to ${BEFORE};
        comment on database ${DATABASE} is '${JUST_PUT_IN}';
        comment on database ${BEFORE} is '${REPLACED}${new Date().toISOString()}';
        commit;
        alter database ${DATABASE} allow_connections true;`);
    } catch (error) {
      // Whichever it is now, people have to get in again. When the server is away, the next run does this.
      await asSuperuser(`alter database ${DATABASE} allow_connections true;`).catch(() => {});
      throw error;
    }
  };
  if (is("back")) {
    if ((await asSuperuser(`select exists (select from pg_database where datname = '${BEFORE}');`)) !== "t") throw new Error("Nothing is there to go back to. What was replaced stays for a week.");
    await putInPlace(BEFORE);
    log("What was there before is back. To undo that, do the same again.");
    return;
  }

  await asSuperuser(`
    set client_min_messages = warning;
    drop database if exists ${NEXT} with (force);
    create database ${NEXT} owner ${OWNER} template template0 encoding 'UTF8' locale_provider builtin builtin_locale 'C.UTF-8' lc_collate 'C' lc_ctype 'C';
    revoke all on database ${NEXT} from public;
    grant connect on database ${NEXT} to goodplay_site;`);
  if (!is("empty")) {
    log("Copying the catalog. That takes some minutes ...");
    // As the owner and never as the superuser, because a copy can hold commands, and with those rights they could start programs.
    await there(`docker exec -i ${name} pg_restore --username ${OWNER} --dbname ${NEXT} --no-owner --no-privileges --single-transaction`, copy());
    if ((await asOwner("select origin from catalog_origin;", NEXT)) !== "igdb") {
      await asSuperuser(`drop database ${NEXT} with (force);`);
      throw new Error("The games in that copy are made up, so nothing was changed. DATABASE_URL in .env says which catalog of this computer is taken.");
    }
    await asOwner(FORGET_RUNS, NEXT);
    await there(`docker exec ${name} vacuumdb --username ${OWNER} --dbname ${NEXT} --schema public --analyze --quiet`);
  }
  await putInPlace(NEXT);
  if (games === 0) await asSuperuser(`drop database ${BEFORE} with (force);`);
  log(is("empty") ? "The database is ready, and empty." : "The catalog is there.");
}

/** Typing the domain takes a moment longer than pressing Enter. */
async function confirm(what: string): Promise<void> {
  const answer = await new Promise<string>((resolve) => {
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    lines.once("close", () => resolve(""));
    lines.question(`${what} Something else takes their place now.\nTo go on, type the domain: `, (line) => {
      resolve(line.trim());
      lines.close();
    });
  });
  if (answer !== domain) throw new Error("That isn't the domain, so nothing was changed.");
}

function copy(): Readable {
  if (flags.from) return createReadStream(flags.from);
  const { pathname, username } = new URL(databaseUrl());
  const dump = spawn("docker", ["compose", "exec", "-T", "db", "pg_dump", "--username", username, "--format=custom", ...(is("no-accounts") ? ["--exclude-table-data=public.account*"] : []), pathname.slice(1)], { stdio: ["ignore", "pipe", "inherit"] });
  // Half a copy has no end that pg_restore would take for one, and then nothing is changed there.
  return dump.stdout;
}

/** Puts what is known into the two texts for Coolify. What somebody has filled in there before stays. */
function writeSettings(host: string, passwords: { owner: string; site: string }): void {
  mkdirSync(FOLDER, { recursive: true, mode: 0o700 });
  const address = (login: string, secret: string) => `postgres://${login}:${secret}@${host}:5432/${DATABASE}`;
  fill("upkeep.env", { DATABASE_URL: address(OWNER, passwords.owner) }, false);
  fill("site.env", { DATABASE_URL: address("goodplay_site", passwords.site), GOODPLAY_URL: `https://${domain}` }, true);
}

function fill(file: string, known: Record<string, string>, fromHere: boolean): void {
  const path = join(FOLDER, file);
  const before = new Map(existsSync(path) ? [...readFileSync(path, "utf8").matchAll(/^(\w+)=(.+)$/gm)].map(([, name = "", value = ""]) => [name, value]) : []);
  const text = readFileSync(join("ops/coolify", file), "utf8").replace(/^(\w+)=$/gm, (line, name: string) => {
    if (known[name]) return `${line}${known[name]}`;
    if (before.has(name)) return `${line}${before.get(name)}`;
    if (name === "GOODPLAY_SECRET") return `${line}${password()}`;
    return fromHere && hasSecret(name) ? `${line}${quoted(readSecret(name))}` : line;
  });
  writeFileSync(path, text, { mode: 0o600 });
}
const quoted = (value: string) => (/[\s#"']/.test(value) ? (value.includes('"') ? `'${value}'` : `"${value}"`) : value);

try {
  const container = await findDatabase();
  log(`The database is ${container.name}.`);
  await prepare(container);
  if (is("new-passwords")) console.log(`\nNext: ${FOLDER}/upkeep.env and ${FOLDER}/site.env have the new passwords. In Coolify replace only the line DATABASE_URL.`);
  else if (FILES.every((file) => existsSync(join(FOLDER, file)))) {
    console.log(`
Next, in Coolify (docs/going-online.md):
  ${FOLDER}/upkeep.env and ${FOLDER}/site.env   Fill in what is empty, paste each into its application, then delete both files
  https://${domain}${BASE_PATH}/callback/google    The address that Google asks for
  https://${domain}${BASE_PATH}/callback/discord   The address that Discord asks for`);
  } else console.log(`\nThe passwords are in Coolify, and here nobody has them any more. If they are missing there, --new-passwords makes new ones.`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  spawnSync("ssh", [...SSH, "-O", "exit", server], { stdio: "ignore" });
  rmSync(sockets, { recursive: true, force: true });
}
