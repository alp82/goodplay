import { readOrigin } from "../core/igdb/store.ts";
import { syncVideos } from "../core/youtube/index.ts";
import { readFlags, run } from "./run.ts";

const { remove } = readFlags(["remove"]);
await run(async ({ sql, signal, log }) => {
  if (remove !== undefined) {
    if (!/^[\w-]{11}$/.test(remove)) throw new Error("Expected --remove=VIDEO_ID");
    await sql`insert into hidden_videos(video_id) values(${remove}) on conflict do nothing`;
    log("Hidden from all games.");
    return;
  }
  if (await readOrigin(sql) !== "igdb") throw new Error("Videos need an IGDB catalog.");
  const { checked, searches } = await syncVideos(sql, signal);
  log(`Checked ${checked} videos, made ${searches} searches.`);
});
