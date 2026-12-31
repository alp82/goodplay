import type { Database } from "../db/client.ts";

export interface Preview {
  token: string;
  title: string;
  design: number;
  count: number;
  position: number;
  tier: string | null;
  covers: string[];
}

export const PAGE_SIZE = 12;

// Pick the page from the narrow index before fetching any book or cover.
// The index contains neither a person's identity nor a copy of their text.
export async function discover(sql: Database, game: number, page: number, size = PAGE_SIZE) {
  const rows = await sql<Preview[]>`
   with picked as materialized (
    select token,place,quality,posted from account_list_places
    where game_id=${game} order by quality desc,posted desc,token desc limit ${size + 1} offset ${page * PAGE_SIZE}
   )
   select p.token, c.book->>'title' as title,(c.book->>'design')::int as design,
     jsonb_array_length(c.book->'items') as count,p.place as position,
     case when p.place>0 and c.book->>'design'='0' and (c.book->'items'->(p.place-1)->>'tier')::int>=0
       then c.book->'groups'->((c.book->'items'->(p.place-1)->>'tier')::int)->>'name' end as tier,
     array(select g.cover_image_id from generate_series(0,5) as seq(i)
       join catalog g on g.game_id=(c.book->'items'->i->>'id')::int
       where g.cover_image_id is not null and not g.erotic order by i) as covers
    from picked p join account_collections c on c.public_key=p.token
    where not c.blocked and c.book->>'audience'='public'
    order by p.quality desc,p.posted desc,p.token desc`;
  return { lists: rows.slice(0, size), more: rows.length > size };
}
