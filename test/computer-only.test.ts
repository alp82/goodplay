import { beforeAll, describe, expect, test } from "vitest";
import { preset } from "../app/computer/parts.ts";
import { record, save } from "../core/computer/answers.ts";
import { testDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await testDatabase();
let get: Awaited<ReturnType<typeof openSite>>;

const [WINDOWS, MAC, BROWSER, STEAM_VR, C64, PS5, XBOX] = [6, 14, 82, 163, 15, 167, 169];
const [EASY, HARD] = ["0 W 1 1 2 1 1 4 N N N 720 30 1080 60", "0 W 4 4 64 4 4 128 N N N 720 30 1080 60"];
/** The higher the points, the better and the better known. The first is out for consoles only, and without a computer it is the best of all. */
const GAMES: { id: number; year: number; points: number; platforms: number[]; needs?: string; popularity?: number; name?: string }[] = [
  { id: 1, year: 2020, points: 99, platforms: [PS5, XBOX], name: "Console Hero" },
  { id: 2, year: 2020, points: 90, platforms: [WINDOWS, PS5], needs: HARD },
  { id: 3, year: 2020, points: 80, platforms: [WINDOWS], needs: EASY, name: "Window Hero" },
  { id: 4, year: 2020, points: 70, platforms: [] },
  { id: 5, year: 2019, points: 95, platforms: [C64] },
  { id: 6, year: 2019, points: 60, platforms: [MAC] },
  { id: 7, year: 2018, points: 94, platforms: [PS5] },
  { id: 8, year: 2017, points: 50, platforms: [BROWSER] },
  { id: 9, year: 2017, points: 40, platforms: [STEAM_VR] },
  // Hardly anybody knows the one that runs, and the other is too demanding.
  { id: 10, year: 2016, points: 45, platforms: [WINDOWS], needs: HARD },
  { id: 11, year: 2016, points: 30, platforms: [WINDOWS], popularity: 1 },
  { id: 12, year: 2015, points: 20, platforms: [WINDOWS], popularity: 2 },
];
const ON_PC = [3, 4, 6, 8, 9, 11, 12, 2, 10];

beforeAll(async () => {
  await sql`insert into catalog_origin (origin) values ('made-up')`;
  await sql`insert into terms (kind, id, name, slug, game_count) values ('platform', ${WINDOWS}, 'PC (Microsoft Windows)', 'win', 5), ('platform', ${PS5}, 'PlayStation 5', 'ps5', 3), ('genre', 10, 'Racing', 'racing', 12)`;
  for (const { id, year, points, platforms, popularity = points, name = `Game ${id}` } of GAMES) {
    await sql`insert into games (igdb_id, name, slug, type_id, imported_at, scene_image_id, scene_kind, scene_width, scene_height) overriding system value values (${id}, ${name}, ${`g${id}`}, 0, now(), ${`scene${id}`}, 'artwork', 1920, 1080)`;
    await sql`
      insert into catalog (game_id, name, sort_name, slug, type_id, cover_image_id, release_precision, release_year, release_date, genre_ids, theme_ids, platform_ids, erotic, popularity,
        score_state, critic_votes, player_votes, combined, critics, players, score_rank)
      select id, name, lower(name), slug, 0, 'cover' || igdb_id, 'year', ${year}::int, make_date(${year}, 1, 1), '{10}', '{}', ${platforms}::int[], false, ${popularity}, 'complete', 9, 9, ${points}, ${points}, ${points}, ${points}
      from games where igdb_id = ${id}`;
    await sql`insert into search_names (game_id, source_game_id, name, normalized, kind) select id, id, name, lower(name), 'name' from games where igdb_id = ${id}`;
  }
  await sql`update catalog_counts set games = ${GAMES.length}`;
  await save(sql, GAMES.flatMap(({ id, needs }) => (needs ? [record(id, needs, "test")] : [])));
  get = await openSite(sql);
}, 60_000);

interface Answer {
  games: { id: number; hint: string | null }[];
  around?: { years: { year: number; id: number }[]; count: { count: number; isMore: boolean }; scene: { imageId: string } | null; found: { total: number } };
}
const asked = async (search: string): Promise<Answer> => {
  const answer = await get(`/computer/top-games?${search}&offset=0`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(preset(1).computer) });
  expect(answer.status, search).toBe(200);
  expect(answer.headers.get("cache-control")).toBe("private, no-store");
  return (await answer.json()) as Answer;
};
const ids = ({ games }: Answer) => games.map(({ id }) => id);
const winners = ({ around }: Answer) => Object.fromEntries(around!.years.map(({ year, id }) => [year, id]));

describe("with a computer", () => {
  test("a game that is known to run on none is nowhere, and one that nobody knows about stays among the unknown ones", async () => {
    const all = await asked("");
    expect(ids(all)).toEqual(ON_PC);
    expect(all.games.map(({ hint }) => hint)).toEqual(["well", ...Array(6).fill(null), "short", "short"]);
    expect(all.around!.count).toEqual({ count: ON_PC.length, isMore: false });
    expect(all.around!.scene!.imageId).toBe("scene3");
    expect(winners(all)).toEqual({ 2020: 3, 2019: 6, 2017: 8, 2016: 11, 2015: 12 });
  });

  test.each(["", "sort=popular", "side=critics", "genre=racing", "genre=racing&sort=popular&side=players"])("each year has the game that its own list begins with: %s", async (search) => {
    const { around } = await asked(search);
    expect(around!.years.length).toBeGreaterThan(3);
    for (const { year, id } of around!.years) {
      const own = await asked(`${search}&from=${year}&to=${year}`);
      expect(ids(own)[0], String(year)).toBe(id);
      expect(own.around!.scene!.imageId, String(year)).toBe(`scene${id}`);
      expect(own.around!.years, "Every year is still there").toEqual(around!.years);
    }
  });

  test("a year of which nobody knows a game isn't among the most popular", async () => {
    expect(winners(await asked("sort=popular"))).toEqual({ 2020: 3, 2019: 6, 2017: 8, 2016: 11 });
  });

  test("whoever asks for a console gets its games, by the menu and in words", async () => {
    const byMenu = await asked("platform=ps5");
    expect(ids(byMenu)).toEqual([1, 7, 2]);
    expect(byMenu.around!.count.count).toBe(3);
    expect(byMenu.around!.scene!.imageId).toBe("scene1");
    expect(winners(byMenu)).toEqual({ 2020: 1, 2018: 7 });
    const inWords = await asked("q=ps5");
    expect(ids(inWords)).toEqual([1, 7, 2]);
    expect(winners(inWords)).toEqual({ 2020: 1, 2018: 7 });
    expect(ids(await asked("q=hero+ps5"))[0]).toBe(1);
  });

  test("a name finds only what there is for a computer", async () => {
    expect(ids(await asked("q=hero"))).toEqual([3]);
  });

  test("only the first games bring along what stands around them", async () => {
    const more = await get("/computer/top-games?offset=24", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(preset(1).computer) });
    expect(Object.keys((await more.json()) as Answer)).toEqual(["games", "more"]);
  });
});

test("without a computer everything is as it was", async () => {
  const page = await (await get("/top-games")).text();
  const list = page.split('aria-label="Results"')[1]!.split("</section>")[0]!;
  expect([...new Set([...list.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id)))]).toEqual([1, 5, 7, 2, 3, 4, 6, 8, 10, 9, 11, 12]);
  expect(page).toContain("scene1");
  expect(page.split('aria-label="Years"')[1]!.split("</nav>")[0]).toContain("cover1");
  expect(page).toMatch(/<output>12 games<\/output>/);
});
