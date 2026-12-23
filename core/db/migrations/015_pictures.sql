-- Whether the catalog names a picture is asked for each one that we don't have yet (core/pictures/).
create index catalog_cover_image on catalog (cover_image_id) where cover_image_id is not null;
create index games_scene_image on games (scene_image_id) where scene_image_id is not null;
