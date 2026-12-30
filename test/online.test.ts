import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, onTestFinished, test } from "vitest";
import { SITE } from "../core/db/rights.ts";
import { JUST_PUT_IN } from "../core/backup/index.ts";
import { restoreBackup } from "../core/fingerprint/backup.ts";
import { FORGET_RUNS } from "../core/upkeep/index.ts";
import { madeUpDatabase } from "./support/database.ts";
import { TEST_SERVER } from "./support/server.ts";

const at = (path: string) => new URL(`../${path}`, import.meta.url).pathname;
const read = (path: string) => readFileSync(at(path), "utf8");
const dockerfile = read("Dockerfile");
const final = dockerfile.split(/^FROM .+$/m).at(-1)!;
const templates = { site: read("ops/coolify/site.env"), upkeep: read("ops/coolify/upkeep.env") };
const settings = (text: string) => [...text.matchAll(/^(\w+)=(.*)$/gm)].map(([, name, value]) => [name!, value!] as const);

describe("the image", () => {
  test("runs nothing as root, and writes only where a volume is", () => {
    expect(final.match(/^USER .+$/gm)).toEqual(["USER node"]);
    expect(final.indexOf("USER node")).toBeLessThan(final.indexOf("CMD "));
    for (const [, path] of final.matchAll(/GOODPLAY_(?:SHARED_FILES|PICTURES|BACKUPS|LAST_CONTAINER)=(\S+)/g)) expect(path).toMatch(/^\/kept\//);
  });

  test("takes in nothing that isn't named, so no .env and no key, and Coolify can hand it no secret", () => {
    const lines = read(".dockerignore").split("\n").filter((line) => line && !line.startsWith("#"));
    expect(lines[0]).toBe("*");
    expect(lines.filter((line) => /env|secret|online|ops|backups/.test(line))).toEqual([]);
    expect(dockerfile).not.toMatch(/^ARG /m);
  });

  test("gets visitors only while it is well, and has time for a backup and a migration", () => {
    expect(final).toMatch(/^HEALTHCHECK --start-period=10m .*"\/tmp\/well"\]$/m);
    expect(read("cli/container.ts")).toContain('join(tmpdir(), "well")');
  });
});

describe("what gets pasted into Coolify", () => {
  test.each(Object.entries(templates))("of %s is kept out of the image, line by line", (_part, text) => {
    const lines = text.split("\n");
    const bare = settings(text).map(([name]) => name).filter((name) => lines[lines.findIndex((line) => line.startsWith(`${name}=`)) - 1] !== "# coolify: literal buildtime=false");
    expect(bare).toEqual([]);
  });

  test("holds no value here but which part it is, and gives each part only its own", () => {
    expect(settings(templates.site).filter(([, value]) => value)).toEqual([["GOODPLAY_PART", "site"]]);
    expect(settings(templates.upkeep).filter(([, value]) => value)).toEqual([["GOODPLAY_PART", "upkeep"]]);
    const names = Object.fromEntries(Object.entries(templates).map(([part, text]) => [part, settings(text).map(([name]) => name)]));
    expect(names.upkeep).toEqual(["GOODPLAY_PART", "DATABASE_URL", "IGDB_CLIENT_ID", "IGDB_CLIENT_SECRET", "YOUTUBE_API_KEY"]);
    expect(settings(templates.site)).toContainEqual(["STEAM_WEB_API_KEY", ""]);
    expect(settings(templates.site)).toContainEqual(["YOUTUBE_API_KEY", ""]);
    expect(names.site!.filter((name) => name.startsWith("IGDB"))).toEqual([]);
  });
});

describe("the superuser of the database", () => {
  const sql = read("ops/coolify/server.sql");

  test("makes two logins that can do little, and no program is one", () => {
    for (const role of [SITE, "goodplay_owner"]) expect(sql).toContain(`alter role ${role} login nosuperuser nocreatedb nocreaterole noreplication nobypassrls;`);
    expect(sql).toContain(`grant connect on database goodplay to ${SITE};`);
  });

  test("asks no table for anything, because a copy from elsewhere could have put something there", () => {
    // "from public" takes a right away from everybody, and the others are the server's own.
    expect(sql.replace(/^--.*$/gm, "").replaceAll(/from (public;|pg_database|pg_stat_activity)/g, "")).not.toMatch(/\b(from|into|update|join)\s+\w+/i);
  });
});

/**
 * A server that has two databases of Coolify and answers what the command asks
 * for. Everything that it hears lands in one file. It keeps its databases as
 * files with "<games> <accounts> <comment>", or "-" for one without a table.
 */
function server({ hasOwner = false, games = 0, accounts = 33, origin = "igdb", breaksAt = "never said", freeGb = 40, hasUpkeep = true, home = "" }: { hasOwner?: boolean; games?: number; accounts?: number; origin?: string; breaksAt?: string; freeGb?: number; hasUpkeep?: boolean; home?: string } = {}) {
  const folder = mkdtempSync(join(tmpdir(), "goodplay-online-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  for (const part of ["bin", "project", "has"]) mkdirSync(join(folder, part));
  symlinkSync(at("ops"), join(folder, "project/ops"));
  const heard = join(folder, "heard");
  writeFileSync(heard, "");
  writeFileSync(join(folder, "has/goodplay"), hasOwner ? `${games} ${accounts}` : "-");
  writeFileSync(join(folder, "bin/ssh"), `#!/bin/bash
while [ "$1" = -o ]; do shift 2; done
[ "$1" != -O ] || exit 0
[[ $2 == *"fingerprint.ts restore"* ]] && { echo "COMMAND $2" >> ${heard}; cat > ${join(folder, "handed.gz")}; echo "03:00:00 Added 2 answers and 1 lists. 0 answers were there already."; exit 0; }
said=$(cat | tr -d '\\0'); printf 'COMMAND %s\\n%s\\n' "$2" "$said" >> ${heard}
cd ${join(folder, "has")}
[[ $2 =~ --dbname\\ ([a-z0-9_]+) ]] && database=\${BASH_REMATCH[1]}
read -r games accounts comment 2>/dev/null < "$database"
case "$2$said" in
  *"${breaksAt}"*) exit 1 ;;
  *GOODPLAY_PART=upkeep*) echo ${hasUpkeep ? "abc123" : ""} ;;
  *"docker ps"*) printf '/other POSTGRES_USER=postgres POSTGRES_DB=postgres\\n/k4c8s POSTGRES_USER=postgres POSTGRES_DB=goodplay\\n' ;;
  *to_regrole*"is null;") echo ${hasOwner ? "f" : "t"} ;;
  *to_regclass*|*relnamespace*) [ "$games" = - ] && echo f || echo t ;;
  *"count(*) from public.games"*) echo "$games" ;;
  *"count(*) from public.accounts"*) echo "$accounts" ;;
  *"select datname from pg_database"*) ls -r ;;
  *to_char*) echo x >> ../clock; echo "2026-12-23T03:00:0$(wc -l < ../clock)Z" ;;
  *pg_database_size*) echo ${2.6 * 1024 ** 3} ;;
  *"df -Pk"*) echo ${freeGb * 1024 ** 2} ;;
  *pg_restore*) echo "$said" > "$database" ;;
  *catalog_origin*) echo ${origin} ;;
  *pending_restart*) echo f ;;
  *) while read -r line; do
    [[ $line =~ ^create\\ database\\ ([a-z0-9_]+) ]] && echo - > "\${BASH_REMATCH[1]}"
    [[ $line =~ ^drop\\ database\\ (if\\ exists\\ )?([a-z0-9_]+) ]] && rm -f "\${BASH_REMATCH[2]}"
    [[ $line =~ ^alter\\ database\\ ([a-z0-9_]+)\\ rename\\ to\\ ([a-z0-9_]+)\\;$ ]] && mv -n "\${BASH_REMATCH[1]}" "\${BASH_REMATCH[2]}"
    [[ $line =~ ^comment\\ on\\ database\\ ([a-z0-9_]+)\\ is\\ (.*)\\;$ ]] && { name=\${BASH_REMATCH[1]}; says=\${BASH_REMATCH[2]}; read -r games accounts _ < "$name"; [ "$games" = - ] && accounts=; echo "$games $accounts $says" > "$name"; }
  done <<< "$said"; exit 0 ;;
esac
`);
  // The database of this computer.
  writeFileSync(join(folder, "bin/docker"), `#!/bin/bash\n[[ "$*" == *pg_database_size* ]] && echo ${2.6 * 1024 ** 3} || echo "HOME $*"\n`);
  for (const program of ["ssh", "docker"]) chmodSync(join(folder, "bin", program), 0o755);
  writeFileSync(join(folder, "copy.dump"), "9 60");
  writeFileSync(join(folder, "wrong.dump"), "9 0");
  writeFileSync(join(folder, "twitch"), "twitch-secret\n");
  return (args: string[], typed = "") => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [at("cli/online.ts"), "someone@server.example", "goodplay.example", ...args.map((one) => one.replace("COPY", join(folder, "copy.dump")).replace("WRONG", join(folder, "wrong.dump")))], {
      cwd: join(folder, "project"), encoding: "utf8", input: typed, env: { ...process.env, STEAM_WEB_API_KEY: "local-steam-key", PATH: `${join(folder, "bin")}:${process.env.PATH}`, SMTP_URL: "smtps://mail.example:465/?name=a#b", IGDB_CLIENT_ID: "twitch-id", IGDB_CLIENT_SECRET: "", IGDB_CLIENT_SECRET_FILE: join(folder, "twitch"), ...(home && { GOODPLAY_DATABASE: home }) },
    });
    const wrote = (file: string) => {
      const path = join(folder, "project/online", file);
      return existsSync(path) ? Object.fromEntries(settings(readFileSync(path, "utf8"))) : null;
    };
    const databases = Object.fromEntries(readdirSync(join(folder, "has")).map((name) => [name, readFileSync(join(folder, "has", name), "utf8").trim()]));
    return { databases, handed: join(folder, "handed.gz"), status, text: stdout + stderr, heard: readFileSync(heard, "utf8"), wrote, folder: join(folder, "project/online") };
  };
}
/** Whether all of it was said, in this order. */
const inOrder = (text: string, ...parts: string[]) => parts.reduce((from, part) => (from < 0 ? from : text.indexOf(part, from)), 0) >= 0;

const TYPED = "goodplay.example\n";
const COPIED = `'${JUST_PUT_IN}'`;

describe("npm run online", () => {
  test("makes the logins, puts the copy in place, and writes down what to paste, which only its owner can read", () => {
    const { status, text, heard, wrote, folder, databases } = server()(["--from=COPY"]);
    expect(text).toContain("The catalog is there.");
    expect(status).toBe(0);
    expect(inOrder(heard, "create database goodplay_next", "pg_restore --username goodplay_owner --dbname goodplay_next ", FORGET_RUNS, "truncate public.account_batches", "alter database goodplay_next rename to goodplay;", `comment on database goodplay is '${JUST_PUT_IN}'`)).toBe(true);
    expect(databases, "The empty one that Coolify made is nothing to go back to").toEqual({ goodplay: `9 60 ${COPIED}` });
    const [site, upkeep] = [wrote("site.env")!, wrote("upkeep.env")!];
    expect(site).toMatchObject({ GOODPLAY_URL: "https://goodplay.example", SMTP_URL: '"smtps://mail.example:465/?name=a#b"', DATABASE_URL: expect.stringMatching(/^postgres:\/\/goodplay_site:\w{64}@k4c8s:5432\/goodplay$/), GOODPLAY_CLOUDFLARE_KEY: "" });
    expect(site.STEAM_WEB_API_KEY).toBe("");
    expect(heard + text).not.toContain("local-steam-key");
    expect(site.GOODPLAY_SECRET).toMatch(/^\w{64}$/);
    expect(upkeep.DATABASE_URL).toMatch(/^postgres:\/\/goodplay_owner:\w{64}@k4c8s:5432\/goodplay$/);
    // The same keys as at home, so nothing has to be filled in for the first start, and the site gets none of them.
    expect(upkeep).toMatchObject({ IGDB_CLIENT_ID: "twitch-id", IGDB_CLIENT_SECRET: "twitch-secret" });
    expect(Object.values(site).join()).not.toContain("twitch");
    expect(heard + text).not.toContain("twitch-");
    expect(text).toContain("stop the one here");
    for (const file of ["site.env", "upkeep.env"]) expect(statSync(join(folder, file)).mode & 0o777).toBe(0o600);
    // Everybody on the server can read the arguments of a command, and what stands on the screen stays there.
    const password = /goodplay_site:(\w+)@/.exec(site.DATABASE_URL!)![1]!;
    expect(heard.split("\n").filter((line) => line.startsWith("COMMAND") && line.includes(password))).toEqual([]);
    expect(text).not.toContain(password);
  });

  test("takes the catalog of this computer, and leaves the accounts at home when told to", () => {
    const [all, some] = [server()([]), server()(["--no-accounts"])];
    expect([all.status, some.status]).toEqual([0, 0]);
    const { username, pathname } = new URL(TEST_SERVER);
    const dump = `HOME compose exec -T db pg_dump --username ${username} --format=custom`;
    const commands = (heard: string) => heard.split("\n").filter((line) => line.startsWith("HOME "));
    expect(commands(all.heard)).toEqual([`${dump} ${pathname.slice(1)}`]);
    expect(commands(some.heard)).toEqual([`${dump} --exclude-table-data=public.account* ${pathname.slice(1)}`]);
    // A finished copy already holds them, and saying so is better than sending them.
    expect(server()(["--from=COPY", "--no-accounts"])).toMatchObject({ status: 2, heard: "" });
  });

  test("has written the passwords down before the server hears them", () => {
    const { status, wrote, text, heard } = server({ breaksAt: "owner_password" })(["--from=COPY"]);
    expect(status).toBe(1);
    expect(heard + text).not.toContain("local-steam-key");
    expect(wrote("site.env")!.DATABASE_URL).toContain("goodplay_site:");
  });

  test("done twice, it changes nothing, and names no file that isn't there", () => {
    const { status, text, heard } = server({ hasOwner: true, games: 5 })([]);
    expect(status).toBe(0);
    expect(text).toContain("The catalog is on that server already");
    expect(text).not.toMatch(/Paste each|--replace/);
    expect(text).toContain("--new-passwords makes new ones");
    expect(heard).not.toMatch(/goodplay_next|pg_restore|rename to goodplay;/);
  });

  test("a file isn't put in place of games without being told to, and that isn't pushed", () => {
    const { status, text, heard } = server({ hasOwner: true, games: 5 })(["--from=COPY"]);
    expect(status).toBe(1);
    expect(text).toContain("nothing was copied");
    expect(text).not.toContain("--replace");
    expect(heard).not.toMatch(/goodplay_next|pg_restore/);
  });

  test("replaces games only for somebody who types the domain, and keeps what was there", () => {
    const world = { hasOwner: true, games: 5 };
    for (const typed of ["", "\n", "yes\n", "goodplay\n"]) {
      const { status, text, heard } = server(world)(["--from=COPY", "--replace"], typed);
      expect(status, typed).toBe(1);
      expect(text).toContain("5 games and 33 accounts");
      expect(heard).not.toMatch(/goodplay_next|pg_restore/);
    }
    const { status, heard, databases } = server(world)(["--from=COPY", "--replace"], TYPED);
    expect(status).toBe(0);
    expect(inOrder(heard, "pg_restore", "alter database goodplay rename to goodplay_before_2026_12_23_03_00_01;", "alter database goodplay_next rename to goodplay;", "commit;")).toBe(true);
    expect(databases).toEqual({ goodplay: `9 60 ${COPIED}`, goodplay_before_2026_12_23_03_00_01: "5 33" });
  });

  test("replaced twice, both stay, and the first comes back when it is named", () => {
    const run = server({ hasOwner: true, games: 9, accounts: 60 });
    expect(run(["--from=WRONG", "--replace"], TYPED).status).toBe(0);
    const second = run(["--from=COPY", "--replace"], TYPED);
    expect(second.text).toContain("2026-12-23 at 03:00 UTC, with 9 games and 60 accounts");
    expect(second.databases).toEqual({ goodplay: `9 60 ${COPIED}`, goodplay_before_2026_12_23_03_00_01: "9 60", goodplay_before_2026_12_23_03_00_02: `9 0 ${COPIED}` });

    // The latest is the wrong file, so nobody guesses.
    for (const flag of ["--back", "--back=2026-12-23T03-00-07"]) {
      const { status, text, databases } = run([flag], TYPED);
      expect(status).toBe(1);
      expect(text).toContain("--back=2026-12-23T03-00-01   2026-12-23 at 03:00 UTC, with 9 games and 60 accounts");
      expect(text).toContain("--back=2026-12-23T03-00-02   2026-12-23 at 03:00 UTC, with 9 games and 0 accounts");
      expect(databases).toEqual(second.databases);
    }
    const back = run(["--back=2026-12-23T03-00-01"], TYPED);
    expect(back.text).toContain("with 9 games and 60 accounts, comes back");
    expect(inOrder(back.heard, "truncate public.account_batches", "alter database goodplay_before_2026_12_23_03_00_01 rename to goodplay;")).toBe(true);
    // It came from no file, so upkeep must not take it for a fresh copy.
    expect(back.databases).toEqual({ goodplay: "9 60 null", goodplay_before_2026_12_23_03_00_02: `9 0 ${COPIED}`, goodplay_before_2026_12_23_03_00_03: `9 60 ${COPIED}` });
    expect(back.text).toContain("To undo that: --back=2026-12-23T03-00-03");
    expect(run(["--back=2026-12-23T03-00-03"], TYPED).databases).toEqual({ goodplay: "9 60 null", goodplay_before_2026_12_23_03_00_02: `9 0 ${COPIED}`, goodplay_before_2026_12_23_03_00_04: "9 60 null" });
  });

  test("an empty one in between costs nothing, and the next copy asks although there are no games", () => {
    const run = server({ hasOwner: true, games: 9, accounts: 60 });
    const empty = run(["--empty", "--replace"], TYPED);
    expect(empty.databases).toEqual({ goodplay: `- ${COPIED}`.replace("- ", "-  "), goodplay_before_2026_12_23_03_00_01: "9 60" });
    const asked = run(["--from=COPY"]);
    expect(asked).toMatchObject({ status: 1, databases: empty.databases });
    expect(asked.text).toContain("with 9 games and 60 accounts");
    expect(run(["--from=COPY"], TYPED).databases).toEqual({ goodplay: `9 60 ${COPIED}`, goodplay_before_2026_12_23_03_00_01: "9 60" });
  });

  test("asks when there are accounts and no games", () => {
    const { status, text, databases } = server({ hasOwner: true, accounts: 60 })(["--from=COPY"]);
    expect(status).toBe(1);
    expect(text).toContain("0 games and 60 accounts");
    expect(databases).toEqual({ goodplay: "0 60" });
  });

  test("puts back the only one that was replaced, for somebody who types the domain", () => {
    const run = server({ hasOwner: true, games: 5 });
    expect(run(["--back"], TYPED)).toMatchObject({ status: 1, text: expect.stringContaining("Nothing is there to go back to") });
    const { databases } = run(["--from=COPY", "--replace"], TYPED);
    expect(run(["--back"], "yes\n")).toMatchObject({ status: 1, databases, text: expect.stringContaining("with 5 games and 33 accounts, comes back") });
    expect(run(["--back"], TYPED)).toMatchObject({ status: 0, databases: { goodplay: "5 33 null" } });
  });

  test("says before the copy that the disk could fill up, and drops nothing for that", () => {
    const run = server({ hasOwner: true, games: 5, freeGb: 7 });
    const { text, heard } = run(["--from=COPY", "--replace"]);
    expect(text).toContain("The disk could fill up, and then the site stops: 7.0 GB are free, and a copy takes about 2.6.");
    expect(heard).not.toMatch(/drop database|pg_restore/);
    run(["--from=COPY", "--replace"], TYPED);
    expect(run(["--from=COPY", "--replace"]).text).toContain("goes by itself after 2026-12-30 at 03:00 UTC");
    expect(server({ hasOwner: true, games: 5 })(["--from=COPY", "--replace"]).text).not.toContain("disk");
  });

  test.each([["the copy is broken", { breaksAt: "pg_restore" }], ["its games are made up", { origin: "made-up" }]])("changes nothing when %s, and keeps the logins that are there", (_what, more) => {
    const { status, heard, wrote } = server({ hasOwner: true, games: 5, ...more })(["--from=COPY", "--replace"], "goodplay.example\n");
    expect(status).toBe(1);
    expect(heard).not.toMatch(/rename to goodplay_before/);
    expect(heard).not.toContain("\\set owner_password");
    expect(wrote("site.env")).toBeNull();
  });

  test("lets people in again when the change of databases breaks off", () => {
    const { status, heard } = server({ breaksAt: "rename to goodplay_before_2" })(["--from=COPY"]);
    expect(status).toBe(1);
    expect(inOrder(heard, "allow_connections false;", "rename to goodplay_before_2", "alter database goodplay allow_connections true;", "drop database if exists goodplay_next")).toBe(true);
  });

  test("refuses a copy after which Postgres could stop for good, also the first one", () => {
    for (const [world, flags] of [[{ freeGb: 4 }, []], [{ hasOwner: true, games: 5, freeGb: 4 }, ["--from=COPY", "--replace"]]] as const) {
      const run = server(world);
      const { status, text, heard } = run([...flags], TYPED);
      expect(status).toBe(1);
      expect(text).toContain("The disk of the server is too full, so nothing was changed: 4.0 GB are free, and a copy takes about 2.6.");
      expect(heard).not.toMatch(/goodplay_next|pg_restore/);
    }
    expect(server({ freeGb: 7 })([]), "It isn't tight enough to refuse").toMatchObject({ status: 0, text: expect.stringContaining("The disk could fill up") });
  });

  test("leaves no half copy behind", () => {
    const { status, databases } = server({ hasOwner: true, games: 5, breaksAt: "vacuumdb" })(["--from=COPY", "--replace"], TYPED);
    expect(status).toBe(1);
    expect(databases).toEqual({ goodplay: "5 33" });
  });

  test("new passwords leave the catalog alone, and say what to replace", () => {
    const { status, text, heard, wrote } = server({ hasOwner: true, games: 5 })(["--new-passwords"]);
    expect(status).toBe(0);
    expect(text).toContain("replace only the line DATABASE_URL");
    expect(heard).toContain("\\set owner_password");
    expect(heard).not.toMatch(/goodplay_next|pg_restore/);
    expect(wrote("upkeep.env")!.DATABASE_URL).toContain("goodplay_owner:");
  });
});

describe("npm run online -- --fingerprints", () => {
  test("hands the answers of this computer to upkeep there, and touches nothing else", async () => {
    const [here, there] = [await madeUpDatabase(), await madeUpDatabase()];
    // Written since the copy was made.
    const later = (await there`delete from fingerprint_answers where id > (select min(id) + 4 from fingerprint_answers)`).count;
    await there`delete from fingerprints`;
    await here`update catalog_origin set origin = 'igdb'`;
    const { status, text, heard, handed } = server({ hasOwner: true, games: 5, home: here.options.database! })(["--fingerprints"]);
    expect(text).toContain("Added 2 answers");
    expect(status).toBe(0);
    expect(heard).toContain("docker exec -i abc123 sh -c");
    expect(heard).not.toMatch(/psql|goodplay_next|pg_restore/);
    expect(later).toBeGreaterThan(5);
    expect(await restoreBackup(there, handed)).toMatchObject({ answers: later, alreadyThere: 5, missing: [] });
    const shown = (sql: typeof here) => sql`select game_id, state, traits from fingerprints order by game_id`;
    expect(await shown(there), "Nothing has to be rebuilt after it").toEqual(await shown(here));
  });

  test("changes nothing when upkeep isn't well, when the games are made up, or together with something else", async () => {
    const madeUp = await madeUpDatabase();
    expect(server({ hasUpkeep: false })(["--fingerprints"])).toMatchObject({ status: 1, text: expect.stringContaining("Upkeep doesn't run on that server") });
    const refused = server({ home: madeUp.options.database! })(["--fingerprints"]);
    expect(refused).toMatchObject({ status: 1, text: expect.stringContaining("made up") });
    expect(refused.heard).not.toContain("restore");
    expect(server()(["--fingerprints", "--replace"])).toMatchObject({ status: 2, heard: "" });
  });
});
