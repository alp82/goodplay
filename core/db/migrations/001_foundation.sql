create extension if not exists pg_trgm;

-- One row: whether this database holds the real catalog or made-up data.
-- Importers refuse to add the other kind, so the two can never mix.
create table catalog_origin (
  only_row boolean primary key default true check (only_row),
  origin text not null check (origin in ('igdb', 'made-up'))
);

-- What the sources say ------------------------------------------------------

-- IGDB's vocabulary: everything that is little more than an id and a name.
-- Rows elsewhere refer to (kind, id) without a foreign key, because a game can
-- carry a keyword that IGDB added after the keywords were read.
create table terms (
  kind text not null,
  id int not null,
  name text not null,
  slug text,
  url text,
  details jsonb not null default '{}',
  game_count int not null default 0,
  primary key (kind, id)
);
create index terms_slug on terms (kind, slug);

create table games (
  id int generated always as identity primary key,
  igdb_id int not null unique,
  name text not null,
  slug text not null,
  summary text,
  type_id smallint not null,
  status_id smallint,
  version_parent_igdb_id int,
  version_title text,
  parent_igdb_id int,
  first_release_date date,
  cover_image_id text,
  cover_width int,
  cover_height int,
  url text,
  hypes int not null default 0,
  genre_ids int[] not null default '{}',
  theme_ids int[] not null default '{}',
  keyword_ids int[] not null default '{}',
  mode_ids int[] not null default '{}',
  perspective_ids int[] not null default '{}',
  series_ids int[] not null default '{}',
  franchise_ids int[] not null default '{}',
  platform_ids int[] not null default '{}',
  similar_igdb_ids int[] not null default '{}',
  source_updated_at timestamptz,
  source_checksum text,
  imported_at timestamptz not null,
  removed_at timestamptz
);

create index games_parent on games (parent_igdb_id) where parent_igdb_id is not null;

-- IGDB's lists of related games, from the game that carries the list.
create table game_links (
  game_id int not null references games on delete cascade,
  kind text not null,
  target_igdb_id int not null,
  primary key (game_id, kind, target_igdb_id)
);
create index game_links_target on game_links (target_igdb_id);

create table alternative_names (
  game_id int not null references games on delete cascade,
  name text not null,
  comment text
);
create index alternative_names_game on alternative_names (game_id);

create table releases (
  igdb_id int primary key,
  game_id int not null references games on delete cascade,
  platform_id int,
  region_id int,
  status_id int,
  date date,
  precision text not null check (precision in ('day', 'month', 'quarter', 'year', 'unknown')),
  label text not null
);
create index releases_game on releases (game_id);

create table game_companies (
  game_id int not null references games on delete cascade,
  company_id int not null,
  developer boolean not null,
  publisher boolean not null,
  porting boolean not null,
  supporting boolean not null,
  primary key (game_id, company_id)
);

create table websites (
  game_id int not null references games on delete cascade,
  type_id int,
  url text not null,
  trusted boolean not null
);
create index websites_game on websites (game_id);

-- The game's id at other services, with the decision whether we rely on it.
create table external_ids (
  id int generated always as identity primary key,
  game_id int not null references games on delete cascade,
  source text not null,
  external_id text not null,
  url text,
  platform_id int,
  decision text not null default 'unchecked'
    check (decision in ('unchecked', 'candidate', 'verified', 'rejected')),
  decided_by text check (decided_by in ('rule', 'person')),
  reason text,
  decided_at timestamptz,
  unique (game_id, source, external_id)
);
create index external_ids_lookup on external_ids (source, external_id);
create unique index external_ids_one_verified on external_ids (source, external_id)
  where decision = 'verified';

-- One row per value a source has published. A changed value ends the old row
-- and adds a new one, so the history stays and scores can be recalculated.
create table observations (
  id bigint generated always as identity primary key,
  game_id int not null references games on delete cascade,
  source text not null check (source in ('igdb', 'steam')),
  audience text not null check (audience in ('critics', 'players')),
  subject text not null,
  measure text not null check (measure in ('rating', 'positive-share')),
  raw_value double precision not null,
  scale_max double precision not null check (scale_max > 0),
  vote_count int not null check (vote_count > 0),
  url text not null,
  details jsonb not null default '{}',
  observed_at timestamptz not null,
  confirmed_at timestamptz not null,
  ended_at timestamptz,
  ended_reason text,
  check (raw_value between 0 and scale_max)
);
comment on column observations.subject is 'What was rated at the source: an IGDB game id or a Steam app id';
comment on column observations.raw_value is 'As published: a rating, or the number of positive reviews';
comment on column observations.scale_max is 'The best possible raw value: 100, or the number of reviews';
create unique index observations_current on observations (game_id, source, audience, subject)
  where ended_at is null;

-- How the imports are going -------------------------------------------------

create table imports (
  id int generated always as identity primary key,
  kind text not null check (kind in ('full', 'update')),
  state text not null check (state in ('running', 'stopped', 'failed', 'done')),
  changed_since timestamptz,
  started_at timestamptz not null,
  finished_at timestamptz,
  error text
);

create table import_progress (
  import_id int not null references imports on delete cascade,
  step text not null,
  next_id int not null,
  last_id int,
  stored_rows int not null default 0,
  done boolean not null default false,
  primary key (import_id, step)
);

create table steam_checks (
  app_id text primary key,
  result text not null check (result in ('reviews', 'no-reviews', 'unknown-app', 'error')),
  error text,
  failures int not null default 0,
  checked_at timestamptz not null,
  due_at timestamptz not null
);

-- Calculated from the tables above, and safe to rebuild at any time ----------

create table foldings (
  game_id int primary key references games on delete cascade,
  main_game_id int not null references games on delete cascade,
  kind text not null check (kind in ('edition', 'addon'))
);
create index foldings_main on foldings (main_game_id);

create table score_models (
  id int generated always as identity primary key,
  parameters jsonb not null,
  created_at timestamptz not null
);

create table game_scores (
  game_id int primary key references games on delete cascade,
  model_id int not null references score_models,
  state text not null check (state in ('complete', 'critics-only', 'players-only', 'too-few-votes')),
  combined real,
  critics real,
  players real,
  rank real,
  critic_votes int not null,
  player_votes int not null,
  breakdown jsonb not null,
  calculated_at timestamptz not null,
  check ((state = 'complete') = (combined is not null))
);

-- One narrow row per game that is listed on its own.
create table catalog (
  game_id int primary key references games on delete cascade,
  name text not null,
  sort_name text not null,
  slug text not null,
  type_id smallint not null,
  cover_image_id text,
  release_date date,
  release_precision text not null,
  release_label text,
  release_year smallint,
  genre_ids int[] not null,
  theme_ids int[] not null,
  platform_ids int[] not null,
  erotic boolean not null,
  popularity int not null,
  score_state text not null,
  combined real,
  critics real,
  players real,
  score_rank real,
  critic_votes int not null,
  player_votes int not null
);
create index catalog_popular on catalog (popularity desc, game_id);
create index catalog_best on catalog (score_rank desc nulls last, popularity desc, game_id);
create index catalog_newest on catalog (release_date desc nulls last, popularity desc, game_id);
create index catalog_name on catalog (sort_name, game_id);
create index catalog_genres on catalog using gin (genre_ids);
create index catalog_themes on catalog using gin (theme_ids);
create index catalog_platforms on catalog using gin (platform_ids);

-- Every name a listed game can be found by, its editions' and add-ons' included.
create table search_names (
  game_id int not null references games on delete cascade,
  source_game_id int not null references games on delete cascade,
  kind text not null check (kind in ('name', 'alternative', 'folded')),
  name text not null,
  normalized text not null,
  primary key (game_id, normalized)
);
-- The leading space lets "% go%" find words that begin with two letters through the index.
create index search_names_trigrams on search_names using gin ((' ' || normalized) gin_trgm_ops);

-- The similar games in order, each with the traits that explain it.
create table similar_games (
  game_id int primary key references games on delete cascade,
  items jsonb not null,
  calculated_at timestamptz not null
);
