import { beforeEach, describe, expect, test } from "vitest";
import { importAll, importChanges, importScenes } from "../core/igdb/import.ts";
import { chooseScene } from "../core/igdb/scene.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { madeUpAppId } from "../made-up/catalog.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { BEGINNING, world } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

const LATER = new Date("2026-12-10T00:00:00Z");

async function snapshot() {
  const tables = ["terms", "games", "game_links", "alternative_names", "releases", "game_companies", "websites"];
  const counts = await Promise.all(
    tables.map(async (table) => [table, (await sql<{ n: number }[]>`select count(*)::int as n from ${sql(table)}`)[0]!.n]),
  );
  return Object.fromEntries(counts) as Record<string, number>;
}

describe("full import", () => {
  test("stores a game with everything that belongs to it", async () => {
    const { options, tables } = await world(sql);
    expect(await importAll(options())).toMatchObject({ state: "done" });

    const [game] = await sql`select * from games where igdb_id = 1`;
    expect(game).toMatchObject({
      name: "Ashfall Keep", slug: "ashfall-keep", type_id: 0, genre_ids: [12, 15], theme_ids: [17, 21],
      keyword_ids: [1, 11, 12], perspective_ids: [3], mode_ids: [1], series_ids: [1], franchise_ids: [1],
      platform_ids: [6, 48, 49], similar_igdb_ids: [2, 9, 10], hypes: 40,
    });
    const id = game!.id as number;
    expect(await sql`select label, precision, date::text, platform_id from releases where game_id = ${id} order by date`).toEqual([
      { label: "4 October 2018", precision: "day", date: "2018-10-04", platform_id: 6 },
      { label: "March 2019", precision: "month", date: "2019-03-01", platform_id: 48 },
    ]);
    expect(await sql`select company_id, developer, publisher from game_companies where game_id = ${id} order by 1`).toEqual([
      { company_id: 1, developer: true, publisher: false },
      { company_id: 2, developer: false, publisher: true },
    ]);
    expect(await sql`select name from alternative_names where game_id = ${id} order by name`).toEqual([
      { name: "AFK" }, { name: "灰の砦" },
    ]);
    expect(await sql`select kind, target_igdb_id from game_links where game_id = ${id}`).toEqual([
      { kind: "dlc", target_igdb_id: 4 },
    ]);
    expect(await sql`select source, external_id from external_ids where game_id = ${id}`).toEqual([
      { source: "steam", external_id: "4000000001" },
    ]);
    expect(await sql`select url, type_id from websites where game_id = ${id}`).toEqual([
      { url: "https://example.com/ashfall-keep", type_id: 1 },
    ]);
    expect((await snapshot()).games).toBe(tables.table("games").size);
  });

  test("stores who can play, in which languages and from what age, without every no that IGDB adds", async () => {
    const { options } = await world(sql);
    await importAll(options());
    const read = (igdbId: number) => sql`
      select multiplayer, voice_language_ids, subtitle_language_ids, interface_language_ids, age_rating_ids from games where igdb_id = ${igdbId}`;
    expect(await read(16)).toEqual([{
      multiplayer: [{ platform: 130, splitscreen: true, offlinemax: 4, onlinemax: 12 }],
      voice_language_ids: [16], subtitle_language_ids: [], interface_language_ids: [7, 16, 21], age_rating_ids: [3, 8, 18],
    }]);
    expect(await read(9)).toEqual([{
      multiplayer: [], voice_language_ids: [], subtitle_language_ids: [], interface_language_ids: [], age_rating_ids: [],
    }]);
    expect(await sql`select name, details from terms where kind = 'language' and id = 27`).toEqual([{ name: "German", details: { locale: "de-DE" } }]);
    expect(await sql`select name, details from terms where kind = 'age-rating' and id = 20`).toEqual([{ name: "12", details: { organization: 4 } }]);
  });

  test("keeps the critic and the player rating apart, each with its scale and count", async () => {
    const { options } = await world(sql);
    await importAll(options());
    const rows = await sql`
      select source, audience, subject, measure, raw_value, scale_max, vote_count, o.url, confirmed_at
      from observations o join games g on g.id = o.game_id where g.igdb_id = 1 order by audience`;
    const shared = {
      source: "igdb", subject: "1", measure: "rating", scale_max: 100,
      url: "https://example.com/made-up-games/ashfall-keep", confirmed_at: BEGINNING,
    };
    expect(rows).toEqual([
      { ...shared, audience: "critics", raw_value: 84.2, vote_count: 31 },
      { ...shared, audience: "players", raw_value: 86.5, vote_count: 912 },
    ]);
    expect(await sql`select from observations o join games g on g.id = o.game_id where g.name = 'Hexagonal Bees'`).toHaveLength(0);
  });

  test("keeps the precision of a release date instead of inventing a day", async () => {
    const { options } = await world(sql);
    await importAll(options());
    const rows = await sql`
      select g.name, r.label, r.precision, r.date::text from releases r join games g on g.id = r.game_id
      where g.igdb_id in (6, 7, 14, 31) order by g.igdb_id`;
    expect(rows).toEqual([
      { name: "Ashfall Keep Remastered", label: "Q3 2026", precision: "quarter", date: "2026-07-01" },
      { name: "Ashfall Tactics", label: "2021", precision: "year", date: "2021-01-01" },
      { name: "Tidelock III", label: "April 2022", precision: "month", date: "2022-04-01" },
      { name: "Untitled Lantern Project", label: "To be announced", precision: "unknown", date: null },
    ]);
  });

  test("goes on after a crash without reading finished pages again", async () => {
    const { options, igdb, client } = await world(sql);
    igdb.interfere = (endpoint, body) =>
      endpoint === "games" && body.includes("id >= 1000") ? { status: 400 } : undefined;
    await expect(importAll(options({ client }))).rejects.toThrow("400");
    expect(await sql`select state from imports`).toEqual([{ state: "failed" }]);
    expect(await sql`select next_id, done from import_progress where step = 'games'`).toEqual([{ next_id: 1000, done: false }]);
    expect(await sql`select from games where igdb_id = 501`).toHaveLength(1);

    igdb.interfere = null;
    igdb.seen.requests.length = 0;
    expect(await importAll(options())).toMatchObject({ importId: 1, state: "done" });
    const asked = igdb.seen.requests.filter((request) => request.startsWith("games"));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("id >= 1000 & id < 1500");
    expect(igdb.seen.requests.filter((request) => request.startsWith("genres"))).toHaveLength(0);
    expect((await snapshot()).games).toBe(39);
  });

  test("stops when asked to and goes on later, ending with the same data", async () => {
    const { options, igdb } = await world(sql);
    const stop = new AbortController();
    igdb.interfere = (endpoint) => {
      if (endpoint === "keywords") stop.abort();
      return undefined;
    };
    expect(await importAll(options({ signal: stop.signal }))).toMatchObject({ state: "stopped" });
    expect((await snapshot()).games).toBe(0);
    igdb.interfere = null;
    expect(await importAll(options())).toMatchObject({ importId: 1, state: "done" });
    const resumed = await snapshot();

    await emptyDatabase(sql);
    await importAll(options());
    expect(await snapshot()).toEqual(resumed);
  });

  test("a second import changes nothing when IGDB hasn't changed", async () => {
    const { options, setTime } = await world(sql);
    await importAll(options());
    const before = await snapshot();
    const observed = await sql`select id, raw_value from observations order by id`;
    setTime(LATER);
    expect(await importAll(options())).toMatchObject({ importId: 2, state: "done" });
    expect(await snapshot()).toEqual(before);
    expect(await sql`select id, raw_value from observations order by id`).toEqual(observed);
    expect(await sql`select distinct observed_at, confirmed_at from observations`).toEqual([
      { observed_at: BEGINNING, confirmed_at: LATER },
    ]);
  });

  test("hides a game that is gone from IGDB, and shows it again when it returns", async () => {
    const { options, tables, setTime } = await world(sql);
    await importAll(options());
    const game = tables.table("games").get(35)!;
    tables.removeGame(35);
    setTime(LATER);
    await importAll(options());
    expect(await sql`select igdb_id from games where removed_at is not null`).toEqual([{ igdb_id: 35 }]);
    tables.put("games", game);
    setTime(new Date("2026-12-11T00:00:00Z"));
    await importChanges(options());
    expect(await sql`select from games where removed_at is not null`).toHaveLength(0);
  });

  test("does not believe that a large part of the catalog disappeared", async () => {
    const { options, tables, setTime } = await world(sql);
    await importAll(options());
    for (let id = 10; id < 30; id += 1) tables.removeGame(id);
    setTime(LATER);
    await expect(importAll(options())).rejects.toThrow("20 of 39 games are missing at IGDB. That is too many to believe, so none is hidden.");
    expect(await sql`select from games where removed_at is not null`).toHaveLength(0);
    // A person can say that it is right.
    expect(await importAll(options({ trust: true }))).toMatchObject({ importId: 3, state: "done", gone: 20 });
    expect(await sql`select from games where removed_at is not null`).toHaveLength(20);
  });

  test("asks for smaller windows when IGDB can't answer a full one", async () => {
    const { options, igdb } = await world(sql);
    igdb.interfere = (endpoint, body) => {
      const [, from, to] = /id >= (\d+) & id < (\d+)/.exec(body) ?? [];
      return endpoint === "games" && Number(to) - Number(from) > 200 ? { status: 504 } : undefined;
    };
    expect(await importAll(options())).toMatchObject({ state: "done" });
    expect((await snapshot()).games).toBe(39);
  });

  test("refuses answers that aren't expanded as documented", async () => {
    const { options, tables } = await world(sql);
    tables.table("games").get(1)!.release_dates = 5;
    await expect(importAll(options())).rejects.toThrow(/release_dates|expanded/);
  });

  test("never adds made-up games to a real catalog, or the other way round", async () => {
    const { options } = await world(sql);
    await importAll(options());
    await expect(importAll(options({ origin: "igdb" }))).rejects.toThrow("made-up data");
  });

  test("two imports can't run at once", async () => {
    const { options } = await world(sql);
    const results = await Promise.allSettled([importAll(options()), importAll(options())]);
    expect(results.map((result) => result.status).toSorted()).toEqual(["fulfilled", "rejected"]);
  });
});

describe("incremental update", () => {
  test("needs a finished import first", async () => {
    const { options } = await world(sql);
    await expect(importChanges(options())).rejects.toThrow("Run a full import first");
  });

  test("reads only what changed, including a part whose game was not touched", async () => {
    const { options, tables, igdb, setTime } = await world(sql);
    await importAll(options());
    setTime(LATER);
    tables.put("games", { ...tables.table("games").get(9)!, name: "The Falconer's Last Debt" });
    tables.put("release_dates", { ...tables.table("release_dates").get(180)!, date: Date.UTC(2027, 5, 1) / 1000, date_format: 0 });
    tables.put("language_supports", { ...tables.table("language_supports").get(1601)!, language: 27 });
    tables.put("keywords", { id: 90, name: "origami", slug: "origami" });
    tables.putGame({ id: 1300, name: "Brand New Kettle", slug: "brand-new-kettle", platforms: [6] });
    igdb.seen.requests.length = 0;

    expect(await importChanges(options())).toMatchObject({ state: "done" });
    expect(await sql`select name from games where igdb_id in (9, 1300) order by igdb_id`).toEqual([
      { name: "The Falconer's Last Debt" }, { name: "Brand New Kettle" },
    ]);
    expect(await sql`select label from releases where igdb_id = 180`).toEqual([{ label: "1 June 2027" }]);
    expect(await sql`select voice_language_ids from games where igdb_id = 16`).toEqual([{ voice_language_ids: [27] }]);
    expect(await sql`select name from terms where kind = 'keyword' and id = 90`).toEqual([{ name: "origami" }]);
    const touched = await sql`select igdb_id from games where imported_at = ${LATER} order by 1`;
    expect(touched).toEqual([{ igdb_id: 9 }, { igdb_id: 16 }, { igdb_id: 18 }, { igdb_id: 1300 }]);
    expect(igdb.seen.requests.filter((request) => request.startsWith("games "))).toHaveLength(3);
  });

  test("looks back from the start of the last import, with an overlap", async () => {
    const { options, igdb, setTime } = await world(sql);
    await importAll(options());
    setTime(LATER);
    igdb.seen.requests.length = 0;
    await importChanges(options());
    const since = BEGINNING.getTime() / 1000 - 3600;
    expect(igdb.seen.requests.find((request) => request.startsWith("games "))).toContain(`updated_at >= ${since}`);
  });

  test("a stopped update goes on with the same period", async () => {
    const { options, tables, igdb, setTime } = await world(sql);
    await importAll(options());
    setTime(LATER);
    tables.put("games", { ...tables.table("games").get(9)!, name: "Renamed" });
    const stop = new AbortController();
    igdb.interfere = (endpoint) => {
      if (endpoint === "companies") stop.abort();
      return undefined;
    };
    expect(await importChanges(options({ signal: stop.signal }))).toMatchObject({ importId: 2, state: "stopped" });
    igdb.interfere = null;
    setTime(new Date("2026-12-20T00:00:00Z"));
    expect(await importChanges(options())).toMatchObject({ importId: 2, state: "done" });
    expect(await sql`select name from games where igdb_id = 9`).toEqual([{ name: "Renamed" }]);
  });

  test("a shop id that moves to another game leaves the first one", async () => {
    const { options, tables, setTime } = await world(sql);
    await importAll(options());
    setTime(LATER);
    // IGDB changes the row and the lists of the games, but only the row gets a new date.
    tables.put("external_games", { ...tables.table("external_games").get(10)!, game: 9 });
    tables.table("games").get(10)!.external_games = [];
    tables.table("games").get(9)!.external_games = [9, 10];
    await importChanges(options());
    expect(
      await sql`
        select g.igdb_id from external_ids e join games g on g.id = e.game_id
        where e.source = 'steam' and e.external_id = ${madeUpAppId(10)}`,
    ).toEqual([{ igdb_id: 9 }]);
  });

  test("a game that was merged into another disappears and leaves its shop id behind", async () => {
    const { options, tables, setTime } = await world(sql);
    await importAll(options());
    await rebuildAll(sql);
    setTime(LATER);
    tables.put("external_games", { ...tables.table("external_games").get(10)!, game: 9 });
    tables.table("games").delete(10);
    tables.table("games").get(9)!.external_games = [9, 10];
    await importChanges(options());
    await rebuildAll(sql);
    expect(await sql`select removed_at from games where igdb_id = 10`).toEqual([{ removed_at: LATER }]);
    expect(
      await sql`
        select g.igdb_id from external_ids e join games g on g.id = e.game_id
        where e.source = 'steam' and e.external_id = ${madeUpAppId(10)} and e.decision = 'verified'`,
    ).toEqual([{ igdb_id: 9 }]);
  });

  test("asks for fewer changes at a time when IGDB can't answer", async () => {
    const { options, tables, igdb, setTime } = await world(sql);
    await importAll(options());
    setTime(LATER);
    for (const id of [1, 9, 10]) tables.put("games", { ...tables.table("games").get(id)!, summary: "New words" });
    igdb.interfere = (endpoint, body) =>
      endpoint === "games" && Number(/limit (\d+)/.exec(body)![1]) > 100 ? { status: 504 } : undefined;
    expect(await importChanges(options())).toMatchObject({ state: "done" });
    expect(await sql`select from games where summary = 'New words'`).toHaveLength(3);
  });

  test("a changed rating ends the old observation and keeps it", async () => {
    const { options, tables, setTime } = await world(sql);
    await importAll(options());
    setTime(LATER);
    const { aggregated_rating: _, aggregated_rating_count: __, ...game } = tables.table("games").get(1)!;
    tables.put("games", { ...game, id: 1, rating: 87.1, rating_count: 930 });
    await importChanges(options());
    const rows = await sql`
      select audience, raw_value, ended_at, ended_reason from observations o join games g on g.id = o.game_id
      where g.igdb_id = 1 order by o.id`;
    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.audience === "critics")).toMatchObject({ ended_at: LATER, ended_reason: "no longer published" });
    expect(rows.filter((row) => row.audience === "players")).toEqual([
      { audience: "players", raw_value: 86.5, ended_at: LATER, ended_reason: "changed" },
      { audience: "players", raw_value: 87.1, ended_at: null, ended_reason: null },
    ]);
  });
});

describe("the wide picture behind a game's page", () => {
  const picture = (id: string, width: number, height: number, type?: number) => ({ id: 1, image_id: id, width, height, ...(type && { image_type: type }) });
  const KEY_ART = 2;
  const ARTWORK = 1;
  const LOGO = 3;

  test("is key art without a logo before anything else, and never a logo", () => {
    const screenshots = [picture("shot", 3840, 2160)];
    const artworks = [picture("banner", 1920, 620, ARTWORK), picture("key", 1920, 1080, KEY_ART), picture("logo", 3840, 1240, LOGO)];
    expect(chooseScene({ artworks, screenshots })).toEqual({ imageId: "key", kind: "key-art", width: 1920, height: 1080 });
    expect(chooseScene({ artworks: artworks.filter(({ image_id: id }) => id !== "key"), screenshots })?.imageId).toBe("banner");
    expect(chooseScene({ artworks: [picture("logo", 3840, 1240, LOGO)] })).toBeNull();
  });

  test("trusts other artworks only when there are several, because a single one mostly has the logo on it", () => {
    const three = ["a", "b", "c"].map((id) => picture(id, 1920, 1080, ARTWORK));
    const screenshots = [picture("shot", 1920, 1080)];
    expect(chooseScene({ artworks: three.slice(0, 2), screenshots })?.imageId).toBe("shot");
    expect(chooseScene({ artworks: three, screenshots })?.imageId).toBe("a");
  });

  test("is wide and has enough pixels, or there is none", () => {
    expect(chooseScene({ screenshots: [picture("small", 1024, 576), picture("tall", 1440, 1920), picture("strip", 4000, 500)] })).toBeNull();
    expect(chooseScene({ screenshots: [{ id: 1, image_id: "unknown" }] })).toBeNull();
    expect(chooseScene({})).toBeNull();
  });

  test("takes the sharpest of a kind", () => {
    expect(chooseScene({ screenshots: [picture("a", 1280, 720), picture("b", 1920, 1080), picture("c", 3840, 2160)] })?.imageId).toBe("b");
  });

  test("comes with a full import, and later alone without anything else", async () => {
    const { options, tables, igdb } = await world(sql);
    const show = (id: number, imageId: string) => {
      tables.put("artworks", { ...picture(imageId, 1920, 620, ARTWORK), id: id * 10, game: id });
      tables.put("games", { ...tables.table("games").get(id)!, artworks: [id * 10] });
    };
    const scenes = () => sql`select igdb_id, scene_image_id, scene_kind from games where scene_image_id is not null order by igdb_id`;
    show(1, "one");
    await importAll(options());
    expect(await scenes()).toEqual([{ igdb_id: 1, scene_image_id: "one", scene_kind: "banner" }]);

    show(2, "two");
    tables.put("games", { ...tables.table("games").get(1)!, name: "Another name", artworks: undefined });
    igdb.seen.requests.length = 0;
    expect(await importScenes(options())).toBe("done");
    expect(await scenes()).toEqual([{ igdb_id: 2, scene_image_id: "two", scene_kind: "banner" }]);
    expect(await sql`select name from games where igdb_id = 1`, "only the picture is new").toEqual([{ name: "Ashfall Keep" }]);
    expect(igdb.seen.requests.every((request) => request.startsWith("games"))).toBe(true);
    // The next update asks for what changed since the last import, and this wasn't one.
    expect(await sql`select kind from imports`).toEqual([{ kind: "full" }]);
  });
});

test("a repeated change page leaves the cursor at the first unread id", async () => {
  const { options, client } = await world(sql);
  await importAll(options());
  const query = client.query.bind(client);
  const page = Array.from({ length: 500 }, (_, i) => ({ id: i + 1 }));
  let calls = 0;
  client.query = async <T>(endpoint: string, body: string) => {
    if (endpoint !== "release_dates") return query<T>(endpoint, body);
    if (++calls > 3) throw new Error("Asked again");
    return page as T[];
  };
  await expect(importChanges(options())).rejects.toThrow("IGDB release_dates");
  expect(calls).toBe(3);
  expect(await sql`select next_id, stored_rows, done from import_progress where import_id = 2 and step = 'release_dates'`)
    .toEqual([{ next_id: 501, stored_rows: 500, done: false }]);
  client.query = query;
  expect(await importChanges(options())).toMatchObject({ importId: 2, state: "done" });
});

test("every change page has strictly increasing whole ids before any game is fetched", async () => {
  const { options, client } = await world(sql);
  await importAll(options());
  const query = client.query.bind(client);
  for (const ids of [[2, 1], [1, 1], [1.5]]) {
    client.query = async <T>(endpoint: string, body: string) => {
      if (endpoint === "release_dates") return ids.map((id) => ({ id, game: 9 })) as T[];
      if (endpoint === "games" && body.includes("where id = (")) throw new Error("Asked for games");
      return query<T>(endpoint, body);
    };
    await expect(importChanges(options())).rejects.toThrow("IGDB release_dates");
  }
});

test("an out-of-order change page is retried at the same cursor", async () => {
  const { options, client } = await world(sql);
  await importAll(options());
  const query = client.query.bind(client);
  const requests: string[] = [];
  client.query = async <T>(endpoint: string, body: string) => {
    if (endpoint !== "release_dates") return query<T>(endpoint, body);
    requests.push(body);
    return (requests.length === 1 ? [{ id: 2 }, { id: 1 }] : [{ id: 1 }, { id: 2 }]) as T[];
  };
  expect(await importChanges(options())).toMatchObject({ state: "done" });
  expect(requests).toEqual([requests[0], requests[0]]);
});

test("imports video links once and drops withdrawn links on the next round", async () => {
  const { tables, options } = await world(sql);
  const game = tables.table("games").get(1);
  if (!game) throw new Error("Missing game");
  for (const id of [1, 2]) tables.put("game_videos", { id, video_id: "abcdefghijk", name: "Launch Trailer" });
  game.videos = [1, 2];
  await importAll(options());
  expect(await sql`select video_id, label from game_videos`).toEqual([{ video_id: "abcdefghijk", label: "Launch Trailer" }]);
  game.videos = [];
  await importAll(options());
  expect(await sql`select * from game_videos`).toHaveLength(0);
});
