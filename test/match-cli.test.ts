import { execFile } from "node:child_process";
import { expect, test } from "vitest";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
await importMadeUpCatalog(sql);

function match(...args: string[]): Promise<{ code: number; text: string }> {
  return new Promise((resolve) => {
    const env = { ...process.env, GOODPLAY_DATABASE: sql.options.database! };
    execFile(process.execPath, ["cli/match.ts", ...args], { env }, (error, out, problems) =>
      resolve({ code: Number(error?.code ?? 0), text: out + problems }));
  });
}
const gameId = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;

test("says how many wait, and not only how many it shows", async () => {
  const game = await gameId(10);
  await sql`
    insert into external_ids (game_id, source, external_id, decision, decided_by, reason, decided_at)
    select ${game}, 'wikidata', 'Q' || number, 'candidate', 'rule', 'Made up', now() from generate_series(1, 1200) number`;
  expect((await match("list", "wikidata")).text).toContain("100 of 1,200 shown.");
}, 30_000);

test("says plainly that a game or an item doesn't exist", async () => {
  const [noGame, noItem] = await Promise.all([
    match("verify", "620", "999999", "It is the same"),
    match("verify", "Q999999", String(await gameId(10)), "It is the same"),
  ]);
  expect(noGame).toEqual({ code: 1, text: "There is no game 999999. The number is in the address of the game's page.\n" });
  expect(noItem.code).toBe(1);
  expect(noItem.text).toContain("We haven't read Q999999 from Wikidata.");
}, 30_000);

test("says where a decision about an edition counts", async () => {
  const [edition, main] = await Promise.all([gameId(3), gameId(1)]);
  const { code, text } = await match("verify", "990099", String(edition), "Steam sells only this one");
  expect(code).toBe(0);
  expect(text).toContain(`is part of game ${main} Ashfall Keep, so this counts there.`);
  expect(await sql`select decision, decided_by from external_ids where external_id = '990099'`).toEqual([{ decision: "verified", decided_by: "person" }]);
}, 30_000);
