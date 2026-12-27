import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, test } from "vitest";
import { compareNeeds, findPart, graphicsCards, presets, processors, readComputer, readNeeds, type Needs } from "../core/computer/index.ts";
import { parseAnswer, record, save } from "../core/computer/answers.ts";
import { restoreComputer, writeComputerBackup } from "../core/computer/backup.ts";
import { prompt, waiting, writeNeeds } from "../core/computer/write.ts";
import { readCatalogQuery } from "../core/catalog/query.ts";
import { findGames } from "../core/catalog/search.ts";
import { testDatabase } from "./support/database.ts";

const pc = { graphics: 2, processor: 2, memory: 8 };
const just = "2 2 8";
const comfortable = "3 3 16";
const line = (i: number, a = just, b = comfortable) => `${i} W ${a} ${b} ? N N 720 30 1080 60`;

test("three numbers are enough to compare, including when a requirement is missing", () => {
  const needs: Needs = { just: pc, comfortable: { graphics: 3, processor: 3, memory: 16 }, ssd: true, vr: null, knows: "partly" };
  expect(compareNeeds(needs, pc)).toBe("enough");
  expect(compareNeeds(needs, { ...pc, memory: 4 })).toBe("short");
  expect(compareNeeds(needs, presets[3]!.computer)).toBe("well");
  expect(compareNeeds({ ...needs, knows: "barely" }, pc)).toBeNull();
  expect(compareNeeds({ ...needs, just: { ...pc, graphics: null } }, pc)).toBeNull();
  expect(readComputer({ ...pc, name: "mine" })).toEqual(pc);
  expect(readComputer({ ...pc, graphics: 5 })).toBeNull();
  expect(readComputer({ ...pc, memory: NaN })).toBeNull();
});

test("part names round trip, and newer parts do not reverse obvious orderings", () => {
  for (const parts of [graphicsCards, processors]) {
    for (const p of parts) expect(findPart(parts, p.name), p.name).toEqual(p);
  }
  const gpu = (s: string) => findPart(graphicsCards, s)!.step;
  expect(gpu("rtx3060 mobile")).toBeLessThan(gpu("GeForce RTX 3060"));
  for (const series of [
    ["GTX 660", "GTX 680"],
    ["RTX 3050", "RTX 3060", "RTX 3070", "RTX 3080"],
    ["RTX 5050", "RTX 5060", "RTX 5070", "RTX 5080", "RTX 5090"],
    ["RX 9060 XT", "RX 9070", "RX 9070 XT"],
  ]) {
    expect(series.map(gpu)).toEqual(series.map(gpu).toSorted());
  }
  expect(findPart(processors, "i5 12400")!.step).toBeGreaterThan(findPart(processors, "i5-2500K")!.step);
});

test("checks rows, without treating uncertainty as a low requirement", () => {
  expect(parseAnswer("1 B")?.answer.just_memory).toBeNull();
  expect(parseAnswer(line(0, "1 1 ?"))?.answer.just_memory).toBeNull();
  for (const bad of ["0 W", line(0, "0 1 4"), line(0, "5 2 8"), line(1, "2 2 32"), line(2, "2 2 NaN"), line(2).replace(" N ", " yes ")])
    expect(parseAnswer(bad)).toBeNull();
  expect(prompt([{ igdb: 100, name: "One\nGame", year: 2024, maker: null }])).toBe("0 | One Game | 2024 | ?");
});

const sql = await testDatabase();
test("resumes once per family, backs up by IGDB, then orders across page boundaries", async () => {
  await sql`insert into games(igdb_id,name,slug,type_id,imported_at) select 100+n,'Title '||n,'g'||n,0,now() from generate_series(1,30)n`;
  await sql`insert into catalog(game_id,name,sort_name,slug,type_id,release_precision,genre_ids,theme_ids,platform_ids,erotic,popularity,score_state,critic_votes,player_votes,combined,score_rank)
 select id,name,name,slug,0,'year','{}','{}','{6}',false,100-id,'none',0,0,100-id,100-id from games`;
  await sql`insert into fingerprint_families values (30,29)`;
  expect(await waiting(sql)).toHaveLength(29);
  const options = { sql, account: "unused", calls: 1, signal: new AbortController().signal, log: () => {} };
  await expect(writeNeeds({ ...options, ask: async () => ({ kind: "limit", message: "limit" }) })).rejects.toThrow("limit");
  await writeNeeds({
    ...options,
    limit: 2,
    ask: async () => ({ kind: "answer", text: line(0, comfortable) + "\n1 B", limits: null, usage: { written: 1, dollars: 0 } }),
  });
  expect(await waiting(sql)).toHaveLength(27);
  await save(sql, [record(129, line(0, just, just), "test"), record(103, line(1), "test")]);
  const folder = await mkdtemp(join(tmpdir(), "computer-"));
  try {
    const path = join(folder, "a.gz");
    await writeComputerBackup(sql, path, new Date());
    await sql`truncate computer_needs`;
    expect((await restoreComputer(sql, path)).added).toBe(4);
    expect((await restoreComputer(sql, path)).alreadyThere).toBe(4);
    await writeFile(path, "bad");
    await expect(restoreComputer(sql, path)).rejects.toThrow("backup");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  expect((await readNeeds(sql)).get(30)).toEqual((await readNeeds(sql)).get(29));
  await sql`insert into search_names(game_id,source_game_id,kind,name,normalized) select id,id,'name',name,lower(name) from games`;
  const matches = await findGames(sql, readCatalogQuery(new URLSearchParams({ q: "Title" })), new Date(), { computer: pc, withPlaces: true });
  expect(matches.games.slice(0, 3).map((g) => g.id)).toEqual([29, 30, 3]);
  const q = readCatalogQuery(new URLSearchParams());
  for (const scored of [true, undefined]) {
    const list = async (page: number) =>
      (await findGames(sql, { ...q, page, sort: scored ? "best" : "popular" }, new Date(), { computer: pc, scored })).games.map((g) => g.id);
    const ids = [...(await list(1)), ...(await list(2))];
    expect(ids.slice(0, 4)).toEqual([29, 30, 3, 2]);
    expect(ids.at(-1)).toBe(1);
    expect(new Set(ids).size).toBe(30);
  }
  const written = await writeNeeds({
    ...options,
    calls: 2,
    ask: async ({ prompt: batch }) => ({
      kind: "answer",
      text: batch.split("\n").map((_, i) => line(i)).join("\n"),
      limits: null,
      usage: { written: 1, dollars: 0 },
    }),
  });
  expect(written).toBe(25);
  expect(await waiting(sql)).toHaveLength(0);
});

test("remakes, remasters and releases three years later get their own answer ahead of the family's", async () => {
  const db = await testDatabase();
  await db`insert into games(igdb_id,name,slug,type_id,imported_at) values
    (201,'Original','original',0,now()),
    (202,'Remake','remake',8,now()),
    (203,'Remaster','remaster',9,now()),
    (204,'Later port','later',11,now()),
    (205,'Earlier port','earlier',11,now()),
    (206,'Original: Game of the Year Edition','goty',10,now()),
    (207,'Original: Ultra Deluxe','expanded',10,now())`;
  await db`insert into catalog(game_id,name,sort_name,slug,type_id,release_precision,release_year,genre_ids,theme_ids,platform_ids,erotic,popularity,score_state,critic_votes,player_votes)
    select id,name,name,slug,type_id,'year',case id when 1 then 2010 when 2 then null when 3 then 2011 when 5 then 2012 else 2013 end,
      '{}','{}','{6}',false,10,'none',0,0 from games`;
  await db`insert into fingerprint_families select id,1 from games where id<>1`;
  await db`update catalog set popularity=100 where game_id=6`;
  expect((await waiting(db)).find((game) => game.igdb === 201)?.name).toBe("Original");
  const queue = async () => (await waiting(db)).map((game) => game.igdb);
  expect(await queue()).toEqual([201, 202, 203, 204, 207]);
  await save(db, [record(201, line(0, just, just), "test")]);
  expect(await queue()).toEqual([202, 203, 204, 207]);
  await save(db, [record(202, line(0, comfortable), "test"), record(203, "1 B", "test"), record(204, line(2), "test")]);
  expect(await queue()).toEqual([207]);
  const needs = await readNeeds(db);
  expect(needs.get(2)?.just.graphics).toBe(3);
  expect(needs.has(3)).toBe(false);
  expect(needs.get(4)?.comfortable.memory).toBe(16);
  expect(needs.get(1)?.comfortable.memory).toBe(8);
  for (const id of [5, 6, 7]) expect(needs.get(id)).toEqual(needs.get(1));
});
