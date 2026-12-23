-- How a game can be played: alone or with others, in which languages, and from what age. All of it is IGDB's.
alter table games
  add column multiplayer jsonb not null default '[]',
  add column voice_language_ids int[] not null default '{}',
  add column subtitle_language_ids int[] not null default '{}',
  add column interface_language_ids int[] not null default '{}',
  add column age_rating_ids int[] not null default '{}';
comment on column games.multiplayer is 'IGDB''s multiplayer_modes in its own words, one entry for each platform it names, without what is empty';

-- Calculated from the modes, the numbers above, the genres and the platforms, by core/catalog/ways.ts.
create table ways_to_play (
  game_id int not null references games on delete cascade,
  way text not null check (way in ('alone', 'together', 'against', 'others', 'crowd')),
  place text not null check (place in ('screen', 'room', 'online', 'unknown')),
  players int check (players > 1),
  primary key (game_id, way, place)
);
comment on column ways_to_play.players is 'The most that can play this way, or null when nobody says';
-- "For two on one couch" asks by way and place, and leaves few games.
create index ways_to_play_way on ways_to_play (way, place, players, game_id);
