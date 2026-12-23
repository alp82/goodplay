-- The highest scores of one side alone.
create index catalog_critics on catalog (critics desc nulls last, popularity desc, game_id);
create index catalog_players on catalog (players desc nulls last, popularity desc, game_id);

-- The one wide picture that a game's page stands in front of, with what kind of picture it is.
alter table games
  add column scene_image_id text,
  add column scene_kind text,
  add check ((scene_image_id is null) = (scene_kind is null));
