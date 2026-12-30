import { hasSecret, readSecret } from "../config.ts";
import type { Database } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import type { Language } from "../language.ts";
import { youtube } from "./client.ts";
import { kindOf, review, visible } from "./rules.ts";

type Client = ReturnType<typeof youtube>;
type Candidate = { game_id: number; name: string; video_id: string; label: string | null; language: Language | null };

/** Keep an outage from erasing good data, but never serve a month-old answer.
 * A failed batch has no timestamp so the next run picks it up again. */
export async function syncVideos(sql: Database, signal: AbortSignal, client = hasSecret("YOUTUBE_API_KEY") ? youtube(readSecret("YOUTUBE_API_KEY")) : null) {
  return withLock(sql, LOCK.videos, "Another video check is running.", async () => {
    await sql`delete from game_videos where language is not null and checked_at < now()-interval '27 days'`;
    await sql`update game_videos set title=null,channel=null where title is not null and checked_at < now()-interval '27 days'`;
    if (!client) return { checked: 0, searches: 0 };
    const rows = await sql<Candidate[]>`
      select v.game_id,g.name,v.video_id,v.label,v.language from game_videos v
      join games g on g.id=v.game_id join catalog c on c.game_id=v.game_id
      where not c.erotic and (checked_at is null or checked_at < now()-interval '10 days')
        and not exists(select from hidden_videos h where h.video_id=v.video_id)
      order by (checked_at is not null) desc,c.popularity desc,v.game_id,v.video_id limit 20000`;
    let checked = 0;
    for (let i = 0; i < rows.length && !signal.aborted; i += 50) {
      const batch = rows.slice(i, i + 50);
      const videos = await client.videos([...new Set(batch.map((row) => row.video_id))]);
      const results = batch.map((row) => {
        const video = videos.find((v) => v.id === row.video_id);
        const info = video && visible(video) && (row.language ? review(video, row.name, row.language) : kindOf(row.label ?? "")) ? video.snippet : null;
        return { game_id: row.game_id, video_id: row.video_id, title: info?.title ?? null, channel: info?.channelTitle ?? null };
      });
      await sql`update game_videos v set checked_at=now(), title=r.title, channel=r.channel
        from jsonb_to_recordset(${sql.json(results)}) as r(game_id int,video_id text,title text,channel text)
        where v.game_id=r.game_id and v.video_id=r.video_id`;
      checked += batch.length;
    }
    await sql`delete from game_videos where language is not null and title is null`;
    return { checked, searches: await searchReviews(sql, signal, client) };
  });
}

/** Reserve each call before sending it. The advisory lock also covers manual runs. */
async function searchReviews(sql: Database, signal: AbortSignal, client: Client) {
  const games = await sql<{ game_id: number; name: string; language: Language }[]>`
    select c.game_id,g.name,l.language from catalog c join games g on g.id=c.game_id
    cross join (values ('en'),('de')) l(language)
    left join video_searches s on s.game_id=c.game_id and s.language=l.language
    where c.popularity>=10 and not c.erotic and length(g.name)>=4
      and (s.asked_at is null or s.asked_at<now()-interval '90 days')
      and not exists(select from game_videos v where v.game_id=c.game_id and v.language=l.language)
      and not exists(select from games other where lower(other.name)=lower(g.name) and other.id<>g.id and other.removed_at is null)
    order by c.popularity desc,c.game_id,l.language
    limit (select greatest(0,100-count(*)) from video_searches where asked_at >=
      date_trunc('day',now(),'America/Los_Angeles'))`;
  let searches = 0;
  for (const { game_id, name, language } of games) {
    if (signal.aborted) break;
    await sql`insert into video_searches(game_id,language) values(${game_id},${language})
      on conflict(game_id,language) do update set asked_at=now()`;
    searches++;
    const ids = await client.search(name, language);
    if (!ids.length) continue;
    for (const video of await client.videos(ids)) {
      if (!review(video, name, language) || !video.snippet) continue;
      const inserted = await sql`insert into game_videos(game_id,video_id,language,title,channel,checked_at)
        select ${game_id},${video.id},${language},${video.snippet.title ?? null},${video.snippet.channelTitle ?? null},now()
        where not exists(select from hidden_videos where video_id=${video.id}) on conflict do nothing`;
      if (inserted.count) break;
    }
  }
  return searches;
}
