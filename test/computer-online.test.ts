import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { record, save } from "../core/computer/answers.ts";
import { writeComputerBackup } from "../core/computer/backup.ts";
import { testDatabase } from "./support/database.ts";

/** What docs/going-online.md says to type for the needs, in its order. */
const steps = () => {
  const text = readFileSync(new URL("../docs/going-online.md", import.meta.url), "utf8").split("### What the games need, once\n")[1]?.split("\n### ")[0] ?? "";
  return { text, blocks: [...text.matchAll(/^ *```sh\n([\s\S]*?)\n *```$/gm)].map(([, block]) => block!.replace(/^ +/gm, "")) };
};

test("the steps for the needs take a backup to upkeep, put it in once, show that all came, and lead back", async () => {
  const [home, there] = [await testDatabase(), await testDatabase()];
  await save(home, [1, 2, 3].map((id) => record(id, "0 W 2 2 8 3 3 16 ? N N 720 30 1080 60", "test")));
  const folder = mkdtempSync(join(tmpdir(), "goodplay-needs-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  for (const part of ["bin", "tmp", "kept"]) mkdirSync(join(folder, part));
  await writeComputerBackup(home, join(folder, "home.gz"), new Date());
  // A server with three containers. Whoever is let into upkeep is in this project, and its /tmp and /kept lie in our folder.
  writeFileSync(join(folder, "bin/ssh"), `#!/bin/bash\n[ "$1" = you@server ] && exec bash -c "$2"\n`);
  writeFileSync(join(folder, "bin/docker"), `#!/bin/bash
case "$1" in
  ps) printf 'aaaaaaaaaaaa\\nbbbbbbbbbbbb\\ncccccccccccc\\n' ;;
  inspect) printf '%s\\n' 'aaaaaaaaaaaa0000 [GOODPLAY_PART=site PORT=1]' 'bbbbbbbbbbbb0000 [GOODPLAY_PART=upkeep PORT=1]' 'cccccccccccc0000 [POSTGRES_DB=goodplay]' ;;
  exec) [ "$2 $3 $4 $5" = "-i bbbbbbbbbbbb sh -c" ] && exec bash -c "$6" ;;
esac
`);
  for (const program of ["ssh", "docker"]) chmodSync(join(folder, "bin", program), 0o755);
  const database = there.options.database!;
  const type = (line: string) => {
    const command = line.replaceAll("/tmp/", `${folder}/tmp/`).replaceAll("/kept/backups/goodplay/", `${folder}/kept/${database}/`).replace("<file>", `${folder}/home.gz`);
    const { status, stdout, stderr } = spawnSync("bash", ["-c", command], { encoding: "utf8", env: { ...process.env, PATH: `${folder}/bin:${process.env.PATH}`, GOODPLAY_DATABASE: database, GOODPLAY_BACKUPS: `${folder}/kept`, GOODPLAY_BACKUPS_COPY: "" } });
    expect(status, `${line}\n${stdout}${stderr}`).toBe(0);
    return stdout;
  };
  const { text, blocks } = steps();
  expect(blocks).toHaveLength(6);
  const [take, putIn, keep, leave, empty, forget] = blocks as [string, string, string, string, string, string];
  /** The page has the number of today's answers. This file has three. */
  const says = (added: number, alreadyThere: number) => JSON.stringify({ added, alreadyThere, missing: 0 });
  type(take);
  expect(type(putIn)).toContain(says(3, 0));
  expect(text).toContain(says(10_055, 0));
  expect(type(putIn), "Once more").toContain(says(0, 3));
  expect(text).toContain(says(0, 10_055));
  const copies = () => (existsSync(join(folder, "kept", database)) ? readdirSync(join(folder, "kept", database)).filter((file) => file.startsWith("computer-")) : []);
  type(keep);
  expect(copies()).toHaveLength(1);
  type(leave);
  expect(readdirSync(join(folder, "tmp"))).toEqual([]);

  const [, statement] = /^psql -U goodplay_owner -d goodplay -c "([^"]+)"$/.exec(empty)!;
  await there.unsafe(statement!);
  expect(await there`select from computer_needs`).toHaveLength(0);
  type(forget);
  expect(copies()).toEqual([]);
  // Two in one second would have one name.
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  type(keep);
}, 60_000);
