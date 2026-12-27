import { expect, test } from "vitest";
import { presets, SCALE } from "../core/computer/index.ts";
import { kinds } from "../app/computer/kinds.ts";
import { family, groupsFor, MINE, preset, press, readChoice, withPart } from "../app/computer/parts.ts";
import { placement } from "../app/computer/placement.ts";
import { testDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

test("every preset has its name, and behind them stands what has other parts", () => {
  expect(kinds).toEqual([...presets.map(({ name }) => name), "My computer"]);
  expect(kinds[MINE]).toBe("My computer");
});

test("the stored names recover each preset, ignoring stale step numbers", () => {
  presets.forEach(({ computer }, kind) => {
    const { parts } = preset(kind);
    expect(readChoice({ kind, parts, computer: {} })?.computer).toEqual(computer);
  });
  expect(readChoice({ kind: 1, parts: ["", "", "8 GB"] })).toBeNull();
  expect(readChoice({ ...preset(0), kind: -1 })).toBeNull();
  expect(readChoice({ ...preset(1), parts: preset(1).parts.with(2, "large") })).toBeNull();
});

/** What a browser gives back after a reload. */
const reloaded = (value: unknown) => readChoice(JSON.parse(JSON.stringify(value)));
const pressed = (kind: number, pc: ReturnType<typeof readChoice>) => press(kind, pc, pc?.own);
const CARD = "NVIDIA GeForce RTX 4070";
const own = preset(2).parts.with(0, CARD);

test("parts are a preset only when all three are its own", () => {
  const mine = withPart(preset(2), 0, CARD)!;
  expect([mine.kind, kinds[mine.kind], mine.parts]).toEqual([MINE, "My computer", own]);
  expect(withPart(mine, 0, preset(2).parts[0]!)?.kind).toBe(2);
  // Also when it isn't the one that somebody began with.
  const [graphics, processor, memory] = preset(3).parts;
  expect(withPart(withPart(withPart(preset(0), 0, graphics!)!, 1, processor!)!, 2, memory!)?.kind).toBe(3);
});

test("own parts outlast a preset and a reload, and the newest ones count", () => {
  const mine = withPart(preset(2), 0, CARD)!;
  const other = reloaded(pressed(0, reloaded(mine)))!;
  expect([other.kind, other.parts]).toEqual([0, preset(0).parts]);
  expect(pressed(MINE, other)).toEqual(mine);
  const newer = withPart(other, 2, "64 GB")!;
  expect(pressed(MINE, pressed(1, newer)).parts).toEqual(preset(0).parts.with(2, "64 GB"));
  // Whoever comes by a preset part by part still has what stood there before.
  expect(pressed(MINE, withPart(mine, 0, preset(2).parts[0]!)).parts).toEqual(own);
});

test("without own parts My computer takes those that stand there, and stays chosen", () => {
  for (const [before, parts] of [[null, preset(1).parts], [preset(3), preset(3).parts]] as const) {
    const mine = reloaded(pressed(MINE, before))!;
    expect([mine.kind, mine.parts]).toEqual([MINE, parts]);
    expect(mine.computer).toEqual(before?.computer ?? preset(1).computer);
  }
});

test("own parts come back when no computer was chosen for a while, unless they are broken", () => {
  expect(press(MINE, null, own)).toEqual(withPart(preset(2), 0, CARD));
  expect(press(3, null, own).own).toEqual(own);
  for (const broken of [null, 7, "x", [], own.with(2, "large")]) {
    expect(press(MINE, null, broken).parts).toEqual(preset(1).parts);
    expect(press(3, null, broken).own).toBeUndefined();
  }
});

test("what browsers stored before becomes My computer, and broken own parts are left out", () => {
  const old = readChoice({ kind: 2, parts: own })!;
  expect([old.kind, old.parts, old.own]).toEqual([MINE, own, own]);
  expect(readChoice({ kind: 2, parts: preset(2).parts })?.kind).toBe(2);
  for (const broken of [null, 7, "x", [], [1, 2, 3], ["", "", ""], own.with(2, "large")]) {
    const read = readChoice({ kind: 1, parts: preset(1).parts, own: broken })!;
    expect([read.kind, read.own]).toEqual([1, undefined]);
  }
  for (const broken of [7, "x", [], {}, { kind: MINE }, { kind: MINE + 1, parts: own }, { kind: MINE, parts: null, own }]) expect(readChoice(broken)).toBeNull();
});

test("families and partial names keep desktop and laptop models separate", () => {
  expect(family("NVIDIA GeForce RTX 4070 Ti")).toBe("GeForce RTX 40");
  expect(family("AMD Radeon RX 6700 XT")).toBe("Radeon RX 6000");
  expect(family("Intel Core i7-10700K")).toBe("Intel Core · Gen 10");
  expect(family("Intel Core i5-1135G7")).toBe("Intel Core · Gen 11");
  expect(family("Intel Core i7-870")).toBe("Intel Core · Gen 1");
  expect(family("Intel Arc 7-Core")).toBe("Intel built-in");
  expect(family("AMD Radeon RX Vega 56")).toBe("Radeon RX Vega");
  expect(family("AMD Ryzen 7 7800X3D")).toBe("AMD Ryzen 7000");
  expect([...groupsFor(0, "Iris").keys()]).toEqual(["Intel built-in"]);
  expect(groupsFor(0, "1060").get("GeForce GTX 10")?.length).toBeGreaterThan(1);
  expect(groupsFor(1, "i5 8265").size).toBe(1);
  expect(groupsFor(0, "no such part").size).toBe(0);
  expect(groupsFor(2, "32").get("")).toEqual(["32 GB"]);
});

test("the visible viewport limits the list even when the keyboard pans the page", () => {
  const field = { top: 135, left: 60, width: 310, height: 44 };
  const desk = { top: 0, left: 0, width: 1650, height: 962 };
  expect(placement(field, desk).up).toBe(false);
  for (const viewport of [desk, { top: 220, left: 0, width: 390, height: 302 }, { top: 0, left: 0, width: 320, height: 260 }]) {
    const bottom = viewport.top + viewport.height;
    const box = placement({ ...field, top: bottom - 50 }, viewport);
    expect(box.up).toBe(true);
    expect(box.top - box.height).toBeGreaterThanOrEqual(viewport.top);
    expect(box.top).toBeLessThan(bottom - 50);
    expect(box.left + box.width).toBeLessThan(viewport.width);
  }
});

test("private hints agree with the catalog order, with unknown and headset games left unmarked", async () => {
  const sql = await testDatabase();
  await sql`insert into games(igdb_id,name,slug,type_id,imported_at) select n,'Game '||n,'g'||n,0,now() from generate_series(1,5)n`;
  await sql`insert into catalog(game_id,name,sort_name,slug,type_id,release_precision,genre_ids,theme_ids,platform_ids,erotic,popularity,score_state,critic_votes,player_votes,combined,score_rank)
    select id,name,name,slug,0,'year','{}','{}','{6}',false,100-id,'none',0,0,100-id,100-id from games`;
  await sql`insert into computer_needs(igdb_id,scale,model,raw,knows,just_graphics,just_processor,just_memory,comfortable_graphics,comfortable_processor,comfortable_memory,vr)
    select n,${SCALE},'test','','well',1,1,case when n=1 then 64 else 2 end,1,1,case when n in (1,4) then 64 else 4 end,n=2
    from generate_series(1,5)n where n<>3`;
  const get = await openSite(sql);
  const post = (path: string, value: unknown) => get("/computer/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(value) });
  expect((await post("top-games", { graphics: 0 })).status).toBe(400);
  const { computer } = preset(1);
  expect((await get("/computer/top-games")).status).toBe(405);
  const response = await post("top-games", computer);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.has("set-cookie")).toBe(false);
  const { games } = await response.json();
  expect(games.map(({ id, hint }: { id: number; hint: string | null }) => [id, hint])).toEqual([
    [5, "well"], [4, "enough"], [2, null], [3, null], [1, "short"],
  ]);
  for (const { id, hint } of games) expect(await (await post("game?id=" + id, computer)).json()).toEqual(hint);
}, 60_000);
