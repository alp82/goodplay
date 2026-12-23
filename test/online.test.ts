import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, onTestFinished, test } from "vitest";
import { SITE } from "../core/db/rights.ts";
import { JUST_PUT_IN } from "../core/backup/index.ts";
import { FORGET_RUNS } from "../core/upkeep/index.ts";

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
    for (const [, path] of final.matchAll(/GOODPLAY_(?:SHARED_FILES|PICTURES|BACKUPS)=(\S+)/g)) expect(path).toMatch(/^\/kept\//);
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
    expect(names.upkeep).toEqual(["GOODPLAY_PART", "DATABASE_URL", "IGDB_CLIENT_ID", "IGDB_CLIENT_SECRET"]);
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

/** A server that has two databases of Coolify and answers what the command asks for. Everything that it hears lands in one file. */
function server({ hasOwner = false, games = 0, hasBefore = false, origin = "igdb", breaksAt = "never said" }: { hasOwner?: boolean; games?: number; hasBefore?: boolean; origin?: string; breaksAt?: string } = {}) {
  const folder = mkdtempSync(join(tmpdir(), "goodplay-online-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  for (const part of ["bin", "project"]) mkdirSync(join(folder, part));
  symlinkSync(at("ops"), join(folder, "project/ops"));
  const heard = join(folder, "heard");
  writeFileSync(heard, "");
  writeFileSync(join(folder, "bin/ssh"), `#!/bin/bash
while [ "$1" = -o ]; do shift 2; done
[ "$1" != -O ] || exit 0
said=$(cat | tr -d '\\0'); printf 'COMMAND %s\\n%s\\n' "$2" "$said" >> ${heard}
case "$2$said" in
  *"${breaksAt}"*) exit 1 ;;
  *"docker ps"*) printf '/other POSTGRES_USER=postgres POSTGRES_DB=postgres\\n/k4c8s POSTGRES_USER=postgres POSTGRES_DB=goodplay\\n' ;;
  *to_regrole*"is null;") echo ${hasOwner ? "f" : "t"} ;;
  *to_regclass*) echo ${games > 0 ? "t" : "f"} ;;
  *"count(*) from public.games"*) echo ${games} ;;
  *"count(*) from public.accounts"*) echo 33 ;;
  *"datname = 'goodplay_before');") echo ${hasBefore ? "t" : "f"} ;;
  *catalog_origin*) echo ${origin} ;;
  *pending_restart*) echo f ;;
esac
`);
  // The database of this computer.
  writeFileSync(join(folder, "bin/docker"), `#!/bin/bash\necho "HOME $*"\n`);
  for (const program of ["ssh", "docker"]) chmodSync(join(folder, "bin", program), 0o755);
  writeFileSync(join(folder, "copy.dump"), "a copy");
  return (args: string[], typed = "") => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [at("cli/online.ts"), "someone@server.example", "goodplay.example", ...args.map((one) => one.replace("COPY", join(folder, "copy.dump")))], {
      cwd: join(folder, "project"), encoding: "utf8", input: typed, env: { ...process.env, PATH: `${join(folder, "bin")}:${process.env.PATH}`, SMTP_URL: "smtps://mail.example:465/?name=a#b" },
    });
    const wrote = (file: string) => {
      const path = join(folder, "project/online", file);
      return existsSync(path) ? Object.fromEntries(settings(readFileSync(path, "utf8"))) : null;
    };
    return { status, text: stdout + stderr, heard: readFileSync(heard, "utf8"), wrote, folder: join(folder, "project/online") };
  };
}
/** Whether all of it was said, in this order. */
const inOrder = (text: string, ...parts: string[]) => parts.reduce((from, part) => (from < 0 ? from : text.indexOf(part, from)), 0) >= 0;

describe("npm run online", () => {
  test("makes the logins, puts the copy in place, and writes down what to paste, which only its owner can read", () => {
    const { status, text, heard, wrote, folder } = server()(["--from=COPY"]);
    expect(text).toContain("The catalog is there.");
    expect(status).toBe(0);
    expect(inOrder(heard, "create database goodplay_next", "pg_restore --username goodplay_owner --dbname goodplay_next ", FORGET_RUNS, "alter database goodplay_next rename to goodplay;", `comment on database goodplay is '${JUST_PUT_IN}'`, "drop database goodplay_before")).toBe(true);
    const [site, upkeep] = [wrote("site.env")!, wrote("upkeep.env")!];
    expect(site).toMatchObject({ GOODPLAY_URL: "https://goodplay.example", SMTP_URL: '"smtps://mail.example:465/?name=a#b"', DATABASE_URL: expect.stringMatching(/^postgres:\/\/goodplay_site:\w{64}@k4c8s:5432\/goodplay$/), GOODPLAY_CLOUDFLARE_KEY: "" });
    expect(site.GOODPLAY_SECRET).toMatch(/^\w{64}$/);
    expect(upkeep.DATABASE_URL).toMatch(/^postgres:\/\/goodplay_owner:\w{64}@k4c8s:5432\/goodplay$/);
    for (const file of ["site.env", "upkeep.env"]) expect(statSync(join(folder, file)).mode & 0o777).toBe(0o600);
    // Everybody on the server can read the arguments of a command, and what stands on the screen stays there.
    const password = /goodplay_site:(\w+)@/.exec(site.DATABASE_URL!)![1]!;
    expect(heard.split("\n").filter((line) => line.startsWith("COMMAND") && line.includes(password))).toEqual([]);
    expect(text).not.toContain(password);
  });

  test("takes the catalog of this computer, and leaves the accounts at home when told to", () => {
    const [all, some] = [server()([]), server()(["--no-accounts"])];
    expect([all.status, some.status]).toEqual([0, 0]);
    expect(all.heard).toMatch(/^HOME compose exec -T db pg_dump .*--format=custom goodplay$/m);
    expect(some.heard).toMatch(/^HOME compose exec -T db pg_dump .*--format=custom --exclude-table-data=public\.account\* goodplay$/m);
    // A finished copy already holds them, and saying so is better than sending them.
    expect(server()(["--from=COPY", "--no-accounts"])).toMatchObject({ status: 2, heard: "" });
  });

  test("has written the passwords down before the server hears them", () => {
    const { status, wrote } = server({ breaksAt: "owner_password" })(["--from=COPY"]);
    expect(status).toBe(1);
    expect(wrote("site.env")!.DATABASE_URL).toContain("goodplay_site:");
  });

  test("done twice, it changes nothing, and names no file that isn't there", () => {
    const { status, text, heard } = server({ hasOwner: true, games: 5 })([]);
    expect(status).toBe(0);
    expect(text).toContain("The catalog is on that server already");
    expect(text).not.toMatch(/Fill in|--replace/);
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
    const { status, heard } = server(world)(["--from=COPY", "--replace"], "goodplay.example\n");
    expect(status).toBe(0);
    expect(inOrder(heard, "pg_restore", "alter database goodplay rename to goodplay_aside;", "alter database goodplay_next rename to goodplay;", "alter database goodplay_aside rename to goodplay_before;", "commit;")).toBe(true);
    expect(heard).not.toContain("drop database goodplay_before with");
  });

  test("puts back what was there before", () => {
    expect(server({ hasOwner: true, games: 5 })(["--back"], "goodplay.example\n")).toMatchObject({ status: 1, text: expect.stringContaining("Nothing is there to go back to") });
    const { status, heard } = server({ hasOwner: true, games: 5, hasBefore: true })(["--back"], "goodplay.example\n");
    expect(status).toBe(0);
    expect(inOrder(heard, "alter database goodplay rename to goodplay_aside;", "alter database goodplay_before rename to goodplay;", "commit;")).toBe(true);
    expect(heard).not.toMatch(/drop database|pg_restore/);
  });

  test.each([["the copy is broken", { breaksAt: "pg_restore" }], ["its games are made up", { origin: "made-up" }]])("changes nothing when %s, and keeps the logins that are there", (_what, more) => {
    const { status, heard, wrote } = server({ hasOwner: true, games: 5, ...more })(["--from=COPY", "--replace"], "goodplay.example\n");
    expect(status).toBe(1);
    expect(heard).not.toMatch(/rename to goodplay_aside/);
    expect(heard).not.toContain("\\set owner_password");
    expect(wrote("site.env")).toBeNull();
  });

  test("lets people in again when the change of databases breaks off", () => {
    const { status, heard } = server({ breaksAt: "goodplay_aside" })(["--from=COPY"]);
    expect(status).toBe(1);
    expect(heard.trimEnd().split("COMMAND").at(-1)).toContain("alter database goodplay allow_connections true;");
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
