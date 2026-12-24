-- The planet behind "All games": where each game with a fingerprint hangs. It is made once, and then
-- games are only added to it, so whoever has found their way there finds it again.
create table planet (
  only_one boolean primary key default true check (only_one),
  rings integer not null,
  start_lat real not null,
  start_lon real not null,
  named_for integer not null,
  made_at timestamptz not null,
  changed_at timestamptz not null
);
comment on column planet.rings is 'The whole ground follows from it (core/planet/grid.ts)';
comment on column planet.named_for is 'How many games it had when its regions got their names';

create table planet_regions (
  id integer primary key,
  level smallint not null check (level between 0 and 2),
  name text not null,
  trait text not null,
  lat real not null,
  lon real not null
);
comment on column planet_regions.level is '0 can be read from far away, 2 only up close';
comment on column planet_regions.trait is 'The address of the trait that gave the name';

-- Without a reference to games: a place is part of the map, and only the rebuild takes one away.
create table planet_places (
  game_id integer primary key,
  cell integer not null,
  is_large boolean not null,
  region_id integer references planet_regions (id) on delete set null,
  placed_at timestamptz not null
);
create unique index planet_places_cell on planet_places (cell);
create index planet_places_region on planet_places (region_id);
comment on column planet_places.cell is 'The upper left one of its four when the cover is large';
