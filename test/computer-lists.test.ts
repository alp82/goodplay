import { beforeAll, expect, test } from "vitest";
import { preset } from "../app/computer/parts.ts";
import { COUNT_LIMIT, PAGE_SIZE } from "../core/catalog/query.ts";
import { testDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await testDatabase();
let get: Awaited<ReturnType<typeof openSite>>;

/** Two racing games of 1981 that nobody can rate yet, and rated games that are only one of both. No needs are known, as on a server before their backup is put in. */
beforeAll(async () => {
  await sql`insert into catalog_origin (origin) values ('made-up')`;
  await sql`insert into terms (kind, id, name, slug, game_count) values ('genre', 10, 'Racing', 'racing', 4), ('genre', 8, 'Platform', 'platform', 2)`;
  await sql`insert into games (igdb_id, name, slug, type_id, imported_at) select n, 'Game ' || n, 'g' || n, 0, now() from generate_series(1, 6) n`;
  await sql`
    insert into catalog (game_id, name, sort_name, slug, type_id, release_precision, release_year, release_date, genre_ids, theme_ids, platform_ids, erotic, popularity,
      score_state, critic_votes, player_votes, combined, critics, players, score_rank)
    select id, name, name, slug, 0, 'year', year, make_date(year, 1, 1), array[genre], '{}', '{6}', false, 100 - id,
      case when rated then 'complete' else 'none' end, 9, 9, points, points, points, points
    from games join (values (1, 1981, 10, false), (2, 1981, 10, false), (3, 1981, 8, true), (4, 1981, 8, true), (5, 1990, 10, true), (6, 1991, 10, true)) as t(n, year, genre, rated) on n = igdb_id,
      lateral (select case when rated then 90 - id end as points) p`;
  get = await openSite(sql);
}, 60_000);

const post = (search: string) => get(`/computer/top-games?${search}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(preset(1).computer) });
interface Answer { games: { id: number; hint: string | null }[]; more: boolean }
const answer = async (search: string) => (await post(search)).json() as Promise<Answer>;
/** What the browser puts together with a computer: first the games with a complete score, and then the others. */
const withComputer = async (search: string) => [...(await answer(`${search}&offset=0`)).games, ...(await answer(`${search}&offset=0&rest=1`)).games].map(({ id }) => id);
const without = async (search: string) => {
  const page = await get(`/top-games?${search}`);
  expect(page.status).toBe(200);
  const list = (await page.text()).split('aria-label="Results"')[1]!.split("</section>")[0]!;
  return [...new Set([...list.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id)))];
};

test("with a computer stand the same games as without one, also when none of them has a complete score", async () => {
  for (const [search, ids] of [["genre=racing&from=1981&to=1981", [1, 2]], ["genre=racing", [5, 6, 1, 2]], ["genre=platform&from=1990&to=1991", [5, 6]]] as const) {
    expect(await without(search), search).toEqual(ids);
    expect(await withComputer(search), search).toEqual(ids);
  }
});

test("until the needs are there, the order is the usual one and nothing is said about any game", async () => {
  const { games } = await answer("sort=popular&offset=0");
  expect(games.map(({ id, hint }) => [id, hint])).toEqual([1, 2, 3, 4, 5, 6].map((id) => [id, null]));
  expect(await (await get("/computer/game?id=1", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(preset(1).computer) })).json()).toBeNull();
});

test("nobody reads on further than the pages of the list go", async () => {
  const last = Math.floor(COUNT_LIMIT / PAGE_SIZE) * PAGE_SIZE;
  for (const rest of ["", "&rest=1"]) {
    expect((await post(`offset=${last}${rest}`)).status).toBe(200);
    for (const offset of [last + PAGE_SIZE, 240_000_000_000]) expect((await post(`offset=${offset}${rest}`)).status, `${offset}${rest}`).toBe(400);
  }
});

test("the last page that may be asked for says that nothing follows", async () => {
  await sql`insert into games (igdb_id, name, slug, type_id, imported_at) select n, 'Game ' || n, 'g' || n, 0, now() from generate_series(100, ${COUNT_LIMIT + 200}) n`;
  await sql`
    insert into catalog (game_id, name, sort_name, slug, type_id, release_precision, genre_ids, theme_ids, platform_ids, erotic, popularity, score_state, critic_votes, player_votes)
    select id, name, name, slug, 0, 'year', '{}', '{}', '{6}', false, 1, 'none', 0, 0 from games where igdb_id >= 100`;
  const last = Math.floor(COUNT_LIMIT / PAGE_SIZE) * PAGE_SIZE;
  const [before, at] = [await answer(`sort=popular&offset=${last - PAGE_SIZE}`), await answer(`sort=popular&offset=${last}`)];
  expect([before.games.length, before.more, at.games.length, at.more]).toEqual([PAGE_SIZE, true, PAGE_SIZE, false]);
});
