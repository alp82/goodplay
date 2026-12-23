-- The highest scores of one side alone.
create index catalog_critics on catalog (critics desc nulls last, popularity desc, game_id);
create index catalog_players on catalog (players desc nulls last, popularity desc, game_id);

-- The one wide picture that a game's page stands in front of, and what kind of picture it is.
alter table games
  add column scene_image_id text,
  add column scene_kind text,
  add column scene_width int,
  add column scene_height int,
  add constraint games_scene_whole check (num_nulls(scene_image_id, scene_kind, scene_width, scene_height) in (0, 4));
