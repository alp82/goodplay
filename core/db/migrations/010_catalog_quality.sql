-- A port under the name of its game is the same game, and is folded into it.
alter table foldings drop constraint foldings_kind_check;
alter table foldings add constraint foldings_kind_check check (kind in ('edition', 'addon', 'port'));

-- What `npm run audit` counted each time, so that the next one can say what got worse.
create table audits (
  id int generated always as identity primary key,
  ran_at timestamptz not null,
  -- The name of each check, and how much it counted.
  counts jsonb not null
);

-- What we know better than the source. Written anew in every rebuild from core/catalog/corrections.ts.
create table corrections (
  game_id int primary key references games on delete cascade,
  name text,
  release_year smallint,
  -- The critics' reviews at the source are of another game with the same name.
  critics_elsewhere boolean not null default false,
  why text not null,
  check (name is not null or release_year is not null or critics_elsewhere)
);

-- What the start page says about the size of the catalog. To count it for every visitor takes most of the page's time.
create table catalog_counts (
  only_row boolean primary key default true check (only_row),
  -- Erotic games are left out, as in the lists that the start page leads to.
  games int not null,
  -- The games with a score from both, from critics and from players.
  "both" int not null,
  critics int not null,
  players int not null
);
insert into catalog_counts (games, "both", critics, players)
select count(*), count(combined), count(critics), count(players) from catalog where not erotic;
