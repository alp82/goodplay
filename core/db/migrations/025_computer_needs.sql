-- Original judgments. Keep even if a game leaves the catalog. One answer per scale and IGDB game.
create table computer_needs (
  igdb_id integer not null check (igdb_id > 0),
  scale integer not null check (scale > 0),
  model text not null,
  written_at timestamptz not null default now(),
  raw text not null,
  knows text not null check (knows in ('well','partly','barely')),
  just_graphics smallint, just_processor smallint, just_memory real,
  comfortable_graphics smallint, comfortable_processor smallint, comfortable_memory real,
  ssd boolean, vr boolean,
  primary key (scale, igdb_id)
);
