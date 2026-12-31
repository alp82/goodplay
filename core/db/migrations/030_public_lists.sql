-- An absent audience means a pre-release list. Its existing link stays
-- unlisted. Do not copy any of those rows into discovery during migration.
alter table account_collections add column hidden_key text,
  add column reports integer not null default 0;
create unique index collections_hidden on account_collections(hidden_key) where hidden_key is not null;

-- One small ordered index entry per game plus game 0 for browsing all lists.
-- No title, account identifier or note is duplicated here.
create table account_list_places (
  token text not null,
  game_id integer not null,
  place integer not null,
  quality integer not null,
  posted timestamptz not null default now(),
  primary key (token,game_id)
);
create index lists_by_game on account_list_places(game_id,quality desc,posted desc,token desc);

-- The old address and every reference to it disappear in the same commit,
-- including on account deletion, moderation and 'take it all away'.
create function refresh_list_places() returns trigger language plpgsql as $$
declare score integer;
begin
  -- A report short of the moderation threshold must not bump the list.
  if tg_op = 'UPDATE' and old.public_key is not distinct from new.public_key
     and old.book is not distinct from new.book then
    return null;
  end if;
  if tg_op <> 'INSERT' and old.public_key is not null then
    delete from account_list_places where token=old.public_key;
  end if;
  if tg_op <> 'DELETE' and new.public_key is not null and new.book->>'audience'='public' then
    score := least(5,jsonb_array_length(new.book->'items')) +
      case when new.book @? '$.items[*] ? (@.note != "" || @.tier >= 0)' then 1 else 0 end;
    insert into account_list_places(token,game_id,place,quality)
      select new.public_key, id, pos, score
      from (select (v->>'id')::int id, n::int pos from jsonb_array_elements(new.book->'items') with ordinality as i(v,n)
            union all select 0,0) items;
  end if;
  return null;
end $$;
create trigger refresh_places after insert or update of public_key,book or delete on account_collections
  for each row execute function refresh_list_places();
