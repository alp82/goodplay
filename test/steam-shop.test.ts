import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { importAll } from "../core/igdb/import.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { createSteamClient, ITEMS_AT_ONCE } from "../core/steam/client.ts";
import { isGerman, withoutMarks } from "../core/steam/german.ts";
import { ASK_AGAIN_AFTER, germanTextOf, type StoreSyncOptions, syncSteamStore } from "../core/steam/store.ts";
import { madeUpAppId, madeUpSteamShop } from "../made-up/catalog.ts";
import { startFakeSteam } from "../made-up/fake-steam.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { fastClock, world } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

const DAY = 24 * 60 * 60 * 1000;

async function setup() {
  await importAll((await world(sql)).options());
  await rebuildAll(sql);
  const shop = madeUpSteamShop();
  const steam = await startFakeSteam(new Map(), shop);
  onTestFinished(() => steam.close());
  let time = new Date("2026-12-02T00:00:00Z");
  const sync = (more: Partial<StoreSyncOptions> = {}) =>
    syncSteamStore({ sql, client: createSteamClient(steam), clock: fastClock, now: () => time, ...more });
  return { shop, steam, sync, passDays: (days: number) => void (time = new Date(time.getTime() + days * DAY)) };
}

const kept = async (id: number) => (await sql`select age, german from steam_store where app_id = ${madeUpAppId(id)}`)[0];
const ageOf = async (igdbId: number) => (await sql<{ age: number | null }[]>`select c.age from catalog c join games g on g.id = c.game_id where g.igdb_id = ${igdbId}`)[0]!.age;

describe("Steam's shop", () => {
  test("tells ages and German texts, all in one question, and is left alone for months", async () => {
    const { steam, sync, passDays } = await setup();
    expect(await sync()).toEqual({ calls: 1, asked: 16, ages: 14, german: 14, ended: "nothing left" });
    expect(steam.askedShop[0]).toHaveLength(16);
    // An add-on has no page.
    expect(steam.askedShop[0]).not.toContain(madeUpAppId(4));
    expect(await kept(2)).toEqual({ age: 12, german: expect.stringContaining("Ein erfundenes Spiel") });
    // An English text comes back where the maker wrote no other.
    expect(await kept(1)).toEqual({ age: 16, german: null });
    expect(await kept(25)).toEqual({ age: null, german: null });
    const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
    expect(await germanTextOf(sql, await idOf(2))).toContain("Ein erfundenes Spiel");
    expect(await germanTextOf(sql, await idOf(25))).toBeNull();
    await sql`update steam_store set german = '[b] Die Mühle [/ b] ist ein Spiel.' where app_id = ${madeUpAppId(2)}`;
    expect(await germanTextOf(sql, await idOf(2))).toBe("Die Mühle ist ein Spiel.");
    expect(await sql`select calls from steam_calls`).toEqual([{ calls: 1 }]);
    passDays(ASK_AGAIN_AFTER - 1);
    expect(await sync()).toMatchObject({ calls: 0, ended: "nothing left" });
    passDays(1);
    expect(await sync()).toMatchObject({ calls: 1, asked: 16 });
  });

  test("takes nothing away when it hides a game, refuses or sends something odd", async () => {
    const { shop, steam, sync, passDays } = await setup();
    await sync();
    const before = await sql`select app_id, age, german from steam_store order by 1`;
    passDays(ASK_AGAIN_AFTER);
    shop.delete(madeUpAppId(2));
    shop.set(madeUpAppId(9), { age: "13", description: "" });
    expect(await sync()).toMatchObject({ asked: 16 });
    expect(await sql`select app_id, age, german from steam_store order by 1`).toEqual(before);

    passDays(ASK_AGAIN_AFTER);
    steam.interfere = () => ({ status: 429 });
    expect(await sync()).toMatchObject({ calls: 6, asked: 0, ended: "refused by Steam" });
    steam.interfere = () => ({ status: 500 });
    // The same question isn't asked again in one run.
    expect(await sync()).toMatchObject({ calls: 1, asked: 0, ended: "nothing left" });
    expect(await sql`select app_id, age, german from steam_store order by 1`).toEqual(before);
    steam.interfere = null;
    expect(await sync()).toMatchObject({ asked: 16 });
  });

  test("an answer without the apps that were asked for is no answer", async () => {
    const { sync } = await setup();
    const client = createSteamClient({ apiUrl: "data:application/json,{\"response\":{}}#" });
    expect(await client.storeItems(["1"])).toMatchObject({ kind: "error" });
    await sync({ client: { ...client, storeItems: async () => ({ kind: "error", reason: "Nothing" }) } });
    expect(await sql`select from steam_store`).toHaveLength(0);
  });

  test("is asked about the best known new games first, and goes on where it stopped", async () => {
    const { steam, sync } = await setup();
    const [{ id }] = await sql<[{ id: number }]>`select id from games where igdb_id = 21`;
    await sql`insert into external_ids (game_id, source, external_id, decision, decided_by) select ${id}, 'steam', 4100000000 + n, 'verified', 'rule' from generate_series(1, ${ITEMS_AT_ONCE}) n`;
    expect(await sync({ limit: 1 })).toMatchObject({ calls: 1, asked: ITEMS_AT_ONCE, ended: "limit reached" });
    expect(steam.askedShop[0]).toContain(madeUpAppId(2));
    expect(await sync()).toMatchObject({ calls: 1, asked: 16, ended: "nothing left" });
    expect(new Set(steam.askedShop.flat()).size).toBe(ITEMS_AT_ONCE + 16);
  });

  test("counts for a game that no board has rated, and only there", async () => {
    const { sync } = await setup();
    expect([await ageOf(2), await ageOf(22)]).toEqual([null, 12]);
    await sync();
    await rebuildAll(sql);
    // The boards say 12 for the second one, and Steam says 18.
    expect([await ageOf(2), await ageOf(22), await ageOf(25)]).toEqual([12, 12, null]);
  });
});

test.each([
  ["Dein Großvater hat dir sein altes Farmgrundstück hinterlassen, und du beginnst ein neues Leben.", true],
  ["America, 1961. You are BJ, member of the Resistance, and die in the war.", false],
  ["Speel als een ridder in de wereld van draken, die alle kastelen wil hebben.", false],
  ["Bygg en by och försvara den mot alla fiender som är på väg.", false],
  ["Jouez avec vos amis dans un monde ouvert.", false],
  ["Extrem erfolgreiches Tower Defense Game", false],
  ["", false],
])("%s", (text, expected) => {
  expect(isGerman(text)).toBe(expected);
});

test.each([
  ["[b] Mein Laden [/ b] ist ein Spiel.", "Mein Laden ist ein Spiel."],
  ["Seit dem [b]  \"Großen Sturm\"  [/ B]. Danach", "Seit dem \"Großen Sturm\". Danach"],
  ["[i]Es ist [B]Zeit[/B].[/i]", "Es ist Zeit."],
  ["Von den Machern von <i>Der Laden</i>. Kaufen!", "Von den Machern von Der Laden. Kaufen!"],
  ["**Keine zweite Chance!**  Mit **50+ Bossen**.", "Keine zweite Chance!  Mit 50+ Bossen."],
  // Names, jokes, and stars that lead to a line below.
  ...["[Bober Bros] Das Loch", "Musiker[7i]", "<oiia> ist ein Spiel", "Box Nation []", "*** Mit Tiefe! ***", "sch**ß auf alles, sch**ß", "Mit Sauerstoff**.\n** Bedingungen gelten."].map((text) => [text, text]),
])("%s, without what makes words bold", (text, expected) => {
  expect(withoutMarks(text!)).toBe(expected);
});
