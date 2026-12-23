import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { BASE_PATH } from "../core/accounts/index.ts";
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
  --replace         Throw away the catalog and the accounts that are on the server already
  --new-passwords   Give the site and upkeep new logins. Without this they get some only once`;

/** Coolify names the container by itself. What makes it ours is its first database. */
const DATABASE = "goodplay";
/** The copy arrives beside the database that is there, so a broken one changes nothing. */
const NEXT = "goodplay_next";
const OWNER = "goodplay_owner";
const FOLDER = "online";

const flags = readFlags(["from", "no-accounts", "empty", "replace", "new-passwords"]);
const [server = "", domain = "", ...more] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
if (!server || more.length > 0 || server.startsWith("-") || !/^[a-z0-9.-]+\.[a-z]+$/.test(domain) || (flags.from !== undefined && (!existsSync(flags.from) || flags["no-accounts"] !== undefined))) {
  console.log(usage);
  process.exit(2);
}
loadEnv();
const is = (name: keyof typeof flags) => flags[name] !== undefined;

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
  /** Everything about logins and databases. It never looks into one of our tables. */
  const asSuperuser = (sql: string) => there(`docker exec -i ${name} psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --username ${superuser} --dbname postgres`, sql);
  const asOwner = (sql: string, database = DATABASE) => there(`docker exec -i ${name} psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --username ${OWNER} --dbname ${database}`, sql);

  const isNew = is("new-passwords") || (await asSuperuser(`select to_regrole('${OWNER}') is null;`)) === "t";
  const passwords = isNew ? { owner: password(), site: password() } : null;
  await asSuperuser((passwords ? `\\set owner_password ${passwords.owner}\n\\set site_password ${passwords.site}\n` : "") + readFileSync("ops/coolify/server.sql", "utf8"));
  // Before anything can go wrong with the copy, because nobody could find out the passwords later.
  if (passwords) writeSettings(name, passwords);
  if ((await asSuperuser("select exists (select from pg_settings where pending_restart);")) === "t") {
    log("The database starts again with its new settings ...");
    await there(`docker restart ${name} >/dev/null && for try in $(seq 60); do docker exec ${name} pg_isready -q -h 127.0.0.1 -U ${superuser} && exit 0; sleep 1; done; exit 1`);
  }

  const hasGames = (await asOwner("select to_regclass('public.games') is not null;")) === "t" && (await asOwner("select exists (select from public.games);")) === "t";
  if (hasGames && !is("replace")) {
    if (is("empty")) return;
    throw new Error("There are games on that server already, so the catalog stayed as it was. --replace throws them away, with the accounts.");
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
    await asOwner(FORGET_RUNS, NEXT);
    await there(`docker exec ${name} vacuumdb --username ${OWNER} --dbname ${NEXT} --schema public --analyze --quiet`);
  }
  await asSuperuser(`drop database if exists ${DATABASE} with (force);\nalter database ${NEXT} rename to ${DATABASE};`);
  log(is("empty") ? "The database is ready, and empty." : "The catalog is there.");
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
  console.log(`
Next, in Coolify (docs/going-online.md):
  ${FOLDER}/upkeep.env and ${FOLDER}/site.env   Fill in what is empty, paste each into its application, then delete both files
  https://${domain}${BASE_PATH}/callback/google    The address that Google asks for
  https://${domain}${BASE_PATH}/callback/discord   The address that Discord asks for`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  spawnSync("ssh", [...SSH, "-O", "exit", server], { stdio: "ignore" });
  rmSync(sockets, { recursive: true, force: true });
}
