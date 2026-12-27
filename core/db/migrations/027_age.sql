-- What Steam's shop in Germany says about an app. An answer that leaves something out takes nothing away.
create table steam_store (
  app_id text primary key,
  age smallint check (age in (0, 6, 12, 16, 18)),
  german text,
  asked_at timestamptz not null
);
comment on column steam_store.age is 'From which age, by the USK or by Steam''s own questions to the maker. Null while Steam has named none';
comment on column steam_store.german is 'The short description, only when it is written in German';
create index steam_store_asked on steam_store (asked_at);

-- From which age a game is, in the steps of the filter. Null when nobody has said it. Calculated by core/catalog/ages.ts.
alter table catalog add column age smallint check (age in (0, 6, 12, 16, 18));
create index catalog_age on catalog (age, game_id);
