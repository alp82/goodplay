import type { Language } from "../language.ts";
import type { Queryable } from "../db/client.ts";
import { type Clip, kindOf } from "./rules.ts";

export async function gameVideos(sql: Queryable, game: number, language: Language): Promise<Clip[]> {
  const rows = await sql<{ video_id: string; label: string | null; title: string; channel: string }[]>`
    select video_id,label,title,channel from game_videos v
    where game_id=${game} and (language is null or language=${language})
      and checked_at > now()-interval '27 days' and title is not null and channel is not null
      and not exists(select from hidden_videos h where h.video_id=v.video_id)
    order by label ilike '%launch%' desc nulls last, video_id`;
  const clips: Clip[] = [];
  for (const { video_id: id, label, title, channel } of rows) {
    const kind = label === null ? "review" : kindOf(label);
    if (!kind || clips.some((c) => c.kind === kind || c.title.toLowerCase() === title.toLowerCase())) continue;
    clips.push({ id, title, channel, kind });
  }
  const order = { trailer: 0, gameplay: 1, review: 2 };
  return clips.sort((a, b) => order[a.kind] - order[b.kind]);
}
