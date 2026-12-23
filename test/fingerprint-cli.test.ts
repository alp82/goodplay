import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { asHandedIn, MADE_UP_DEFINITION, madeUpJudgement, madeUpList } from "../made-up/fingerprints.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
beforeAll(() => importMadeUpCatalog(sql));
const folder = await mkdtemp(join(tmpdir(), "goodplay-fingerprints-"));
afterAll(() => rm(folder, { recursive: true }));

/** Runs a command the way a writer does. With `killAfter`, it dies in the middle. */
function command(args: string[], killAfter?: number): Promise<{ code: number | null; text: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["cli/fingerprint.ts", ...args], { env: { ...process.env, GOODPLAY_DATABASE: sql.options.database! } });
    let text = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (text += String(data)));
    const timer = killAfter === undefined ? undefined : setTimeout(() => child.kill("SIGKILL"), killAfter);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, text });
    });
  });
}

/** Many commands one after the other, each a program of its own. On a busy computer that takes a while. */
const LONG = 60_000;

const list = madeUpList();
const save = async (name: string, content: unknown) => {
  const path = join(folder, name);
  await writeFile(path, typeof content === "string" ? content : JSON.stringify(content));
  return path;
};
const gamesIn = (text: string) => [...text.matchAll(/^## game (\d+): /gm)].map((match) => Number(match[1]));
const answersFor = (games: number[], writer: string) => games.map((game) => asHandedIn(game, list, madeUpJudgement(list, game, writer)));

test("a run from the list to the backup, with every command", { timeout: LONG }, async () => {
  expect(await command([])).toMatchObject({ code: 2, text: expect.stringContaining("For a writer:") });
  expect(await command(["next", "--writer=anna"])).toMatchObject({ code: 1, text: expect.stringContaining("No list of traits is in place yet.") });

  const definition = await save("definition.json", MADE_UP_DEFINITION);
  expect(await command(["check", definition])).toMatchObject({ code: 0, text: expect.stringContaining("is fine: 3 groups, 10 traits") });
  expect(await command(["check", await save("bad.json", { ...MADE_UP_DEFINITION, version: "" })])).toMatchObject({ code: 1 });
  expect(await command(["start", definition, "--games=6", "--twice=2"])).toMatchObject({ code: 0, text: expect.stringContaining("6 games, the first 2 for two writers each") });
  expect((await command(["list"])).text).toContain("creatures.birds (score, presence)");
  expect(await command(["next"])).toMatchObject({ code: 1, text: expect.stringContaining("Say who you are") });

  const first = await command(["next", "--writer=anna", "--count=4"]);
  const games = gamesIn(first.text);
  expect({ code: first.code, games: games.length }).toEqual({ code: 0, games: 4 });
  const [good, ...rest] = answersFor(games, "anna");
  const mixed = await command(["submit", await save("mixed.json", [good, { ...rest[0], knows: "" }]), "--writer=anna"]);
  expect(mixed.code).toBe(1);
  expect(mixed.text).toContain(`Refused: ${games[1]} `);
  expect(mixed.text).toContain("1 stored, 0 already there, 1 refused.");
  const file = await save("answers.json", [good, ...rest]);
  expect(await command(["submit", file, "--writer=anna"])).toEqual({ code: 0, text: "3 stored, 1 already there, 0 refused.\n" });

  const rest2 = gamesIn((await command(["next", "--writer=ben", "--count=9"])).text);
  expect(rest2).toHaveLength(4);
  expect((await command(["next", "--writer=anna"])).code).toBe(4);
  const [bens, ...others] = answersFor(rest2, "ben");
  const inventing = { ...bens, knows: "well", choices: { weather: { seasons: ["monsoon"] } }, unknown: [] };
  expect(await command(["submit", await save("ben.json", [inventing, ...others]), "--writer=ben"])).toEqual({
    code: 0, text: expect.stringMatching(/^Stored without some choices: \d+ .+\n  - weather\.seasons has no choice "monsoon"\.\n4 stored, /),
  });
  await command(["submit", await save("cleo.json", answersFor(gamesIn((await command(["next", "--writer=cleo"])).text), "cleo")), "--writer=cleo"]);
  expect((await command(["next", "--writer=anna"])).code).toBe(3);

  const status = (await command(["status"])).text;
  expect(status).toContain("6 of 6 games (100%)");
  expect(status).toContain("Left      0 games\n");
  expect(status).toContain('Choices that the list lacks, left out of the answers:\n  weather.seasons "monsoon": 1 game');
  expect((await command(["settle"])).text).toContain("2 games have several answers.");
  const backup = join(folder, "backup.jsonl.gz");
  expect(await command(["backup", backup])).toMatchObject({ code: 0 });
  expect((await command(["restore", backup])).text).toContain("Added 0 answers and 0 lists.");
});

test("a writer that is killed at any moment gets the same games again and loses no answer", { timeout: LONG }, async () => {
  await sql`truncate fingerprint_lists, fingerprint_refusals restart identity cascade`;
  await command(["start", await save("definition.json", MADE_UP_DEFINITION), "--games=100"]);
  const { text } = await command(["next", "--writer=anna", "--count=5"]);
  const games = gamesIn(text);
  const file = await save("answers.json", answersFor(games, "anna"));
  const moments = [40, 80, 100, 120, 140, 160, 200, 250];
  await Promise.all(moments.map((moment) => command(["next", "--writer=anna", "--count=5"], moment)));
  await Promise.all(moments.map((moment) => command(["submit", file, "--writer=anna"], moment)));
  // A file goes in as a whole or not at all.
  const [stored] = await sql<{ count: number }[]>`select count(*)::int from fingerprint_answers`;
  expect([0, 5]).toContain(stored!.count);
  expect((await command(["submit", file, "--writer=anna"])).text).toMatch(/^(5 stored, 0|0 stored, 5) already there, 0 refused\.$/m);
  expect((await sql`select game_id from fingerprint_answers order by id`).map((row) => row.game_id)).toEqual(games);
});
