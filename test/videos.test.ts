import { expect, test } from "vitest";
import type { Video } from "../core/youtube/client.ts";
import { gameVideos } from "../core/youtube/read.ts";
import { kindOf, review, visible } from "../core/youtube/rules.ts";
import { syncVideos } from "../core/youtube/sync.ts";
import { madeUpDatabase } from "./support/database.ts";

const clip = (title: string, id = "abcdefghijk"): Video => ({
  id,
  snippet: { title, channelTitle: "Games", liveBroadcastContent: "none", defaultAudioLanguage: "en" },
  status: { privacyStatus: "public", embeddable: true, madeForKids: false },
  contentDetails: { duration: "PT45S" },
  player: { embedWidth: "640", embedHeight: "1138" },
});

test("reject uncertain labels and spoilers", () => {
  expect(kindOf("Launch Trailer")).toBe("trailer");
  expect(kindOf("Gameplay Video")).toBe("gameplay");
  expect(kindOf("Gameplay Trailer")).toBeNull();
  for (const title of ["Walkthrough Part 2", "Final boss", "Das Ende", "Komplettlösung", "Spoilers"]) expect(visible(clip(title))).toBe(false);
});

test("require public unrestricted embeds and a known audience", () => {
  const v = clip("Trailer");
  expect(visible(v)).toBe(true);
  for (const status of [{ madeForKids: true }, { embeddable: false }, { privacyStatus: "private" }])
    expect(visible({ ...v, status: { ...v.status, ...status } })).toBe(false);
  expect(visible({ ...v, status: { privacyStatus: "public", embeddable: true } })).toBe(false);
  expect(visible({ ...v, contentDetails: { contentRating: { ytRating: "ytAgeRestricted" } } })).toBe(false);
  expect(visible({ ...v, contentDetails: { regionRestriction: { blocked: ["DE"] } } })).toBe(false);
});

test("a short review needs a vertical player, brief duration, language and the exact game", () => {
  const v = clip("Ashfall Keep Review #shorts #gaming");
  expect(review(v, "Ashfall Keep", "en")).toBe(true);
  expect(review(v, "Ashfall Keep", "de")).toBe(false);
  expect(review({ ...v, player: { embedHeight: "360", embedWidth: "640" } }, "Ashfall Keep", "en")).toBe(false);
  expect(review({ ...v, contentDetails: { duration: "PT2M" } }, "Ashfall Keep", "en")).toBe(false);
  for (const name of ["Ashfall", "Ashfall Keep 2", "Ashfall Keep DLC", "Ashfall Keep mod"]) {
    expect(review(clip(`${name} review #shorts`), "Ashfall Keep", "en")).toBe(false);
  }
});

const sql = await madeUpDatabase();
test("checks batches, hides a decision, removes missing videos and forgets expired data without a key", async () => {
  const [{ id }] = await sql<[{ id: number }]>`select id from games where igdb_id=1`;
  await sql`insert into game_videos(game_id,video_id,label) select ${id},lpad(i::text,11,'0'),'Trailer' from generate_series(1,51) i`;
  const sizes: number[] = [];
  const client = {
    videos: async (ids: string[]) => {
      sizes.push(ids.length);
      return ids.map((key) => clip("Trailer", key));
    },
    search: async () => [] as string[],
  };
  const signal = new AbortController().signal;
  await syncVideos(sql, signal, client);
  expect(sizes).toEqual([50, 1]);
  expect(await gameVideos(sql, id, "en")).toHaveLength(1);
  await sql`insert into hidden_videos select video_id from game_videos`;
  expect(await gameVideos(sql, id, "en")).toEqual([]);
  await sql`delete from hidden_videos`;
  await sql`update game_videos set checked_at=now()-interval '11 days'`;
  await syncVideos(sql, signal, { ...client, videos: async () => [] });
  expect(await gameVideos(sql, id, "en")).toEqual([]);
  await sql`update game_videos set title='Old',checked_at=now()-interval '28 days'`;
  await syncVideos(sql, signal, null);
  expect(await sql`select title from game_videos where title is not null`).toHaveLength(0);
});

test("only matching language reviews surface and an empty search consumes a turn", async () => {
  await sql`truncate game_videos,video_searches`;
  const [{ id }] = await sql<[{ id: number }]>`select id from games where igdb_id=1`;
  await sql`update catalog set popularity=case when game_id=${id} then 100 else 0 end`;
  const signal = new AbortController().signal;
  const client = {
    videos: async () => [clip("Ashfall Keep review #shorts #gaming")],
    search: async () => ["abcdefghijk"],
  };
  expect((await syncVideos(sql, signal, client)).searches).toBe(2);
  expect(await gameVideos(sql, id, "de")).toEqual([]);
  expect(await gameVideos(sql, id, "en")).toMatchObject([{ kind: "review" }]);
  expect((await syncVideos(sql, signal, client)).searches).toBe(0);
});
