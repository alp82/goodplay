-- What keeps the catalog fresh, and how it went ------------------------------

create table upkeep_runs (
  id int generated always as identity primary key,
  -- "killed" is what a run is called that still said "running" when the next one began.
  state text not null check (state in ('running', 'done', 'failed', 'stopped', 'killed')),
  started_at timestamptz not null,
  finished_at timestamptz
);

create table upkeep_steps (
  id int generated always as identity primary key,
  run_id int not null references upkeep_runs on delete cascade,
  step text not null,
  -- "doubted": the numbers looked wrong, so the last good state stayed.
  state text not null check (state in ('running', 'done', 'failed', 'doubted', 'stopped', 'killed')),
  started_at timestamptz not null,
  finished_at timestamptz,
  counts jsonb not null default '{}',
  error text
);
create index upkeep_steps_latest on upkeep_steps (step, id desc);
create index upkeep_steps_run on upkeep_steps (run_id);

-- A roll call asks for every game's id, checksum and ratings, and for nothing else.
alter table imports
  drop constraint imports_kind_check,
  add constraint imports_kind_check check (kind in ('full', 'update', 'roll-call')),
  drop constraint imports_state_check,
  add constraint imports_state_check check (state in ('running', 'stopped', 'failed', 'doubted', 'done'));

-- What an import has found out and not yet dealt with, so that a killed one goes on.
create table import_findings (
  import_id int not null references imports on delete cascade,
  igdb_id int not null,
  finding text not null check (finding in ('gone', 'changed')),
  primary key (import_id, igdb_id)
);

-- Calls to Steam by the hour. An app that is asked about every hour has one row in steam_checks and 24 calls a day.
create table steam_calls (
  hour timestamptz primary key,
  calls int not null
);
insert into steam_calls select date_trunc('hour', checked_at), count(*) from steam_checks group by 1;

alter table steam_checks
  -- By which share the reviews grew in a day, between the last two answers.
  add column growth real,
  -- Since when Steam says that most of an app's reviews are gone. It is believed after a day.
  add column doubted_at timestamptz;

-- A shop's word in external_ids stays when IGDB gives the shop another name.
update terms set slug = lower(name) where kind = 'external-source';
