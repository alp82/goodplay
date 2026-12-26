import { beforeEach, describe, expect, test } from "vitest";
import { decideMatch, type Match, settleMatches } from "../core/matching/matches.ts";
import { matchedSources } from "../core/sources.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(async () => {
  await emptyDatabase(sql);
  await importMadeUpCatalog(sql);
  await sql`delete from external_ids`;
});

const AT = new Date("2026-12-02T00:00:00Z");
const gameId = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
const setGone = (igdbId: number, isGone: boolean) => sql`update games set removed_at = ${isGone ? AT : null} where igdb_id = ${igdbId}`;

describe.each(matchedSources)("a decision about an id of %s", (source) => {
  /** Settles what the rules say about "Q7", by the game's number at IGDB. */
  const settle = async (said: Record<number, Match["decision"]>) => {
    const matches = await Promise.all(Object.entries(said).map(async ([game, decision]): Promise<Match> => ({ id: "Q7", gameId: await gameId(Number(game)), decision, reason: "A rule" })));
    await sql.begin((tx) => settleMatches(tx, source, () => Promise.resolve(matches), AT));
  };
  const decide = async (igdbId: number, decision: "verified" | "rejected") => {
    const decided = { source, id: "Q7", gameId: await gameId(igdbId), decision, reason: "I looked", at: AT };
    await sql.begin((tx) => decideMatch(tx, decided));
  };
  const standing = async () => (await sql<{ line: string }[]>`
    select g.igdb_id || ' ' || e.decision || ' by ' || e.decided_by as line from external_ids e join games g on g.id = e.game_id
    where e.source = ${source} order by g.igdb_id`).map(({ line }) => line);

  test("is never written over by a rule", async () => {
    await decide(1, "rejected");
    await settle({ 1: "verified", 2: "candidate" });
    expect(await standing()).toEqual(["1 rejected by person", "2 candidate by rule"]);
  });

  test("moves an id from one game to another in one go", async () => {
    await settle({ 1: "verified", 2: "rejected" });
    await settle({ 1: "rejected", 2: "verified" });
    expect(await standing()).toEqual(["1 rejected by rule", "2 verified by rule"]);
  });

  test("waits while the game is gone, and takes the id back from whoever got it meanwhile", async () => {
    await decide(1, "verified");
    await setGone(1, true);
    await settle({ 2: "verified" });
    expect(await standing()).toEqual(["1 candidate by person", "2 verified by rule"]);
    await setGone(1, false);
    await settle({ 1: "verified", 2: "rejected" });
    expect(await standing()).toEqual(["1 verified by person", "2 rejected by rule"]);
  });

  test("gives way to a later one, also when its game was gone at the time", async () => {
    await decide(1, "verified");
    await setGone(1, true);
    await settle({});
    await decide(2, "verified");
    await setGone(1, false);
    await settle({ 1: "rejected", 2: "verified" });
    expect(await standing()).toEqual(["1 rejected by rule", "2 verified by person"]);
  });
});

test("an id that nothing speaks for any more goes, unless IGDB brought it", async () => {
  const game = await gameId(1);
  for (const source of matchedSources) {
    await sql.begin((tx) => settleMatches(tx, source, () => Promise.resolve([{ id: "Q7", gameId: game, decision: "verified", reason: "A rule" }]), AT));
    await sql.begin((tx) => settleMatches(tx, source, () => Promise.resolve([]), AT));
  }
  expect(await sql`select source from external_ids`).toEqual([{ source: "steam" }]);
});

test("a second Wikidata decision replaces the first, but a second Steam app can stand beside it", async () => {
  const game = await gameId(1);
  for (const source of ["wikidata", "steam"] as const) {
    for (const id of source === "steam" ? ["1", "2"] : ["Q1", "Q2"]) {
      await sql.begin((tx) => decideMatch(tx, { source, id, gameId: game, decision: "verified", reason: "I looked", at: AT }));
    }
  }
  expect(await sql`select external_id from external_ids where decision = 'verified' order by external_id`).toEqual(
    ["1", "2", "Q2"].map((external_id) => ({ external_id })),
  );
});
