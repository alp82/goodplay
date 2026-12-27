-- A library is replaced or removed as a whole. Its revision survives removal,
-- so an old browser cannot put the games back after a disconnect.
alter table account_lists
  add column steam_revision integer not null default 0,
  add column steam_games jsonb not null default '[]'
    check (jsonb_typeof(steam_games) = 'array' and jsonb_array_length(steam_games) <= 50000);
