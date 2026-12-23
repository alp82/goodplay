-- Game fingerprints: what writers say about a game, trait by trait -----------

-- Every list of traits that was ever worked with. An answer belongs to one of them.
create table fingerprint_lists (
  version text primary key,
  definition jsonb not null,
  -- Writers get work for the list that was started last.
  started_at timestamptz not null
);

-- The games a list is wanted for, best known first.
create table fingerprint_queue (
  version text not null references fingerprint_lists on delete cascade,
  game_id int not null references games on delete cascade,
  position int not null,
  answers_wanted smallint not null check (answers_wanted between 1 and 3),
  primary key (version, game_id)
);

-- Which writer was given which game. A row stays after the answer came in,
-- because an answer for a game that the writer never got is a mix-up.
create table fingerprint_handouts (
  version text not null references fingerprint_lists on delete cascade,
  writer text not null,
  game_id int not null references games on delete cascade,
  given_at timestamptz not null,
  -- From then on another writer may get the game. A late answer still counts.
  due_at timestamptz not null,
  primary key (version, writer, game_id)
);

-- One writer's judgement of one game. Added once and never changed.
create table fingerprint_answers (
  id int generated always as identity primary key,
  version text not null references fingerprint_lists,
  -- No cascade: hours of work must not vanish together with a game.
  game_id int not null references games,
  writer text not null,
  knows text not null check (knows in ('well', 'partly', 'barely')),
  traits jsonb not null,
  unknown text[] not null,
  left_out jsonb not null default '{}',
  written_at timestamptz not null,
  unique (version, game_id, writer)
);
comment on column fingerprint_answers.left_out is 'Choices that the writer named and the list lacks, such as {"world.beings": ["undead"]}. They count for nothing.';
comment on column fingerprint_answers.traits is 'By address, such as {"challenge.dexterity": 8}. What is absent here and in unknown was judged as 0, false or no choice.';
create index fingerprint_answers_time on fingerprint_answers (version, written_at);

-- What was handed in and didn't fit the list, with the reasons.
create table fingerprint_refusals (
  id int generated always as identity primary key,
  writer text not null,
  version text,
  game_id int,
  reasons text[] not null,
  refused_at timestamptz not null
);
create index fingerprint_refusals_game on fingerprint_refusals (version, game_id);

-- What the unattended writers used, so that the effort for the next games can be chosen.
create table fingerprint_calls (
  id int generated always as identity primary key,
  version text not null references fingerprint_lists on delete cascade,
  game_id int not null references games on delete cascade,
  effort text not null,
  outcome text not null check (outcome in ('stored', 'refused', 'failed', 'limit', 'stopped')),
  seconds int not null,
  tokens int,
  -- The first or the second account of the run. Its name stays outside.
  account smallint not null,
  -- How full the limits of the account were, from 0 to 1, such as {"seven_day": 0.4}.
  limits jsonb,
  called_at timestamptz not null
);
create index fingerprint_calls_version on fingerprint_calls (version, id);

-- Calculated from the tables above, and safe to rebuild at any time ----------

create table fingerprints (
  version text not null references fingerprint_lists on delete cascade,
  game_id int not null references games on delete cascade,
  -- Waiting: more answers are wanted, so this can still change.
  state text not null check (state in ('settled', 'waiting')),
  -- Two answers that clash. A third writer decides.
  disputed boolean not null,
  -- How many answers it was made from. Those who barely know the game don't count.
  answers smallint not null check (answers > 0),
  traits jsonb not null,
  unknown text[] not null,
  calculated_at timestamptz not null,
  primary key (version, game_id)
);

-- Ports, remasters and bundles in the catalog, with the game that is judged in their place.
create table fingerprint_families (
  game_id int primary key references games on delete cascade,
  judged_game_id int not null references games on delete cascade
);
create index fingerprint_families_judged on fingerprint_families (judged_game_id);
