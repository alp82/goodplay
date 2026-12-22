-- What Wikidata says about video games. Which game an item is gets decided in external_ids.
create table wikidata_items (
  item text primary key check (item ~ '^Q[1-9][0-9]*$'),
  kind text not null default 'unread' check (kind in ('unread', 'game', 'other')),
  label text,
  release_year smallint,
  igdb_ids int[] not null default '{}',
  igdb_slugs text[] not null default '{}',
  steam_ids text[] not null default '{}',
  listed_version bigint not null,
  read_version bigint,
  read_at timestamptz,
  removed_at timestamptz
);
comment on column wikidata_items.kind is 'Whether Wikidata calls it a game, or something else that has an id of a game, such as a series';
comment on column wikidata_items.igdb_slugs is 'Only from statements without IGDB''s number';
comment on column wikidata_items.listed_version is 'The version in the last list. The item is due when read_version differs';
create index wikidata_items_due on wikidata_items (item) where removed_at is null and read_version is distinct from listed_version;

create table wikidata_names (
  item text not null references wikidata_items on delete cascade,
  name text not null,
  language text not null,
  primary key (item, name)
);

create table wikidata_links (
  item text not null references wikidata_items on delete cascade,
  kind text not null,
  url text not null,
  primary key (item, kind)
);

-- When all items were listed, so that a stopped run goes on instead of listing again.
create table wikidata_lists (
  listed_at timestamptz primary key,
  items int not null
);
