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
