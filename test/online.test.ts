import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { SITE } from "../core/db/rights.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const compose = read("ops/online/compose.yaml");
/** Every service with what stands below it. */
const services = Object.fromEntries(
  [...compose.split(/^services:\n/m)[1]!.split(/^networks:\n/m)[0]!.matchAll(/^ {2}(\w+):\n((?: {4}.*\n|\s*\n| {2}#.*\n)+)/gm)].map(([, name, text]) => [name!, text!]),
);

describe("the public server", () => {
  test("has the parts that these tests look at", () => {
    expect(Object.keys(services)).toEqual(["db", "site", "upkeep", "proxy"]);
  });

  test("can be reached through its proxy only, and the database has no way out", () => {
    expect(Object.keys(services).filter((name) => /^ {4}ports:/m.test(services[name]!))).toEqual(["proxy"]);
    expect(services.db).toMatch(/^ {4}networks: \[inside\]$/m);
    expect(compose).toMatch(/^ {2}inside:\n {4}internal: true$/m);
  });

  test("runs nothing as root, and no part can change its program, gain a right or take all the memory", () => {
    const safe = /^x-safe: &safe\n((?: {2}.*\n)+)/m.exec(compose)![1]!;
    for (const rule of ["read_only: true", "cap_drop: [ALL]", 'security_opt: ["no-new-privileges:true"]', "restart: unless-stopped"]) expect(safe).toContain(rule);
    const goodplay = /^x-goodplay: &goodplay\n((?: {2}.*\n)+)/m.exec(compose)![1]!;
    expect(goodplay).toMatch(/<<: \*safe[\s\S]*user: /);
    for (const [name, text] of Object.entries(services)) {
      expect(text, name).toMatch(/<<: \*(safe|goodplay)/);
      expect(text, name).toContain("mem_limit: ");
    }
    expect(services.db).toContain("user: postgres");
    expect(read("Dockerfile").match(/^USER .+$/gm)).toEqual(["USER node", "USER 1000:1000"]);
  });

  test("gets its secrets as files, and none is written down here", () => {
    for (const name of ["PASSWORD", "SECRET", "DATABASE_URL", "SMTP_URL", "IGDB"]) {
      expect(compose.match(new RegExp(`^ +\\w*${name}\\w*: .*$`, "gm")) ?? [], name).toEqual(
        { PASSWORD: ["      POSTGRES_PASSWORD_FILE: /run/secrets/postgres_password"], SECRET: Array(2).fill("      GOODPLAY_SECRETS: /run/secrets") }[name] ?? [],
      );
    }
  });

  test("sends nothing into its image that isn't named, so no .env and no key", () => {
    const lines = read(".dockerignore").split("\n").filter((line) => line && !line.startsWith("#"));
    expect(lines[0]).toBe("*");
    expect(lines.filter((line) => /env|secret|online$|backups/.test(line))).toEqual([]);
  });

  test("asks its tables as the superuser nowhere, and gives each part a login of its own", () => {
    const script = read("ops/online/online.sh");
    const asSuperuser = script.split("\n").filter((line) => line.includes("--username goodplay "));
    // For the logins, and for an empty database.
    expect(asSuperuser.map((line) => /--dbname (\w+)/.exec(line)?.[1])).toEqual(["postgres", "postgres"]);
    expect(script).not.toContain("postgres://goodplay:");
    const roles = read("ops/online/roles.sql");
    for (const role of [SITE, "goodplay_owner"]) {
      expect(roles).toContain(`alter role ${role} login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password`);
      expect(script).toContain(`postgres://${role}:%s@db:5432/goodplay`);
    }
  });

  test("has a script that the shell can read, with every action explained", () => {
    const script = new URL("../ops/online/online.sh", import.meta.url).pathname;
    execFileSync("bash", ["-n", script]);
    const text = read("ops/online/online.sh");
    const actions = /^case \$action in ([\w |]+)\) ;;/m.exec(text)![1]!.split(" | ");
    for (const action of actions) expect(text).toContain(`  ops/online/online.sh ${action}`);
  });

  test("knows every setting that its example names", () => {
    const names = [...read("ops/online/settings.example").matchAll(/^(\w+)=/gm)].map((match) => match[1]!);
    expect(names).toContain("GOODPLAY_HOST");
    const used = compose + read("ops/online/online.sh");
    expect(names.filter((name) => !used.includes(`\${${name}`))).toEqual([]);
  });
});
