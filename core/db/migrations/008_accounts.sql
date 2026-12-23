-- People with an account, their ways to sign in, and what they said about games.
-- None of this can be fetched again. No rebuild and no import touches it, and
-- nothing here refers to a table of the catalog.

create table accounts (
  id text primary key,
  -- Confirmed by a mail to it, by Google or by Discord. Somebody who came
  -- without one, as from Steam, has a stand-in that ends in ".invalid".
  email text not null unique check (email = lower(email)),
  -- Nobody gets an account with an address that isn't theirs, so there is no other value.
  email_verified boolean not null check (email_verified),
  -- Accounts of the same person that have become this one. A device that was signed in to one of them finds its way here.
  joined text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One browser that is signed in. Neither its network address nor its name is kept.
create table account_sessions (
  id text primary key,
  account_id text not null references accounts on delete cascade,
  token text not null unique,
  -- How somebody came in there. When they take that way away, this browser is signed out.
  way text not null check (way in ('mail', 'credential', 'google', 'steam', 'discord')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index account_sessions_account on account_sessions (account_id);
create index account_sessions_expiry on account_sessions (expires_at);

-- A way to sign in: "credential" is a password, all others are the number that Google, Steam or Discord gave.
create table account_ways (
  id text primary key,
  account_id text not null references accounts on delete cascade,
  way text not null check (way in ('credential', 'google', 'steam', 'discord')),
  their_id text not null,
  password text check ((password is not null) = (way = 'credential')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (way, their_id),
  unique (account_id, way)
);

-- What somebody has started and not finished: a link in a mail, or the way to Google and back.
-- The identifier is a hash, so nobody can use a link after reading this table.
create table account_proofs (
  id text primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index account_proofs_identifier on account_proofs (identifier);
create index account_proofs_expiry on account_proofs (expires_at);

-- How often something was tried. The key is a keyed hash of an address or a network, so it names nobody.
create unlogged table account_tries (
  key text primary key,
  tries int not null,
  ends_at timestamptz not null
);
create index account_tries_end on account_tries (ends_at);

-- One list of games for each account. The revision goes up with every change to it.
create table account_lists (
  account_id text primary key references accounts on delete cascade,
  revision int not null default 0,
  -- "Forget everything": what was said before counts for nothing, also when it arrives later.
  forgotten_at timestamptz,
  -- The revision in which that happened. A device that has seen it knows what it does.
  forgotten_in int,
  check ((forgotten_at is null) = (forgotten_in is null))
);

-- The last word about each game. Null means that it was taken back, and stays for a
-- while, so that a device that was offline doesn't bring the old word back.
create table account_verdicts (
  account_id text not null references account_lists on delete cascade,
  game_id int not null check (game_id > 0),
  verdict text check (verdict in ('loved', 'fine', 'no', 'want')),
  said_at timestamptz not null,
  changed_at timestamptz not null,
  revision int not null,
  primary key (account_id, game_id)
);

-- What somebody corrected about a trait, in the same way.
create table account_leanings (
  account_id text not null references account_lists on delete cascade,
  trait text not null check (length(trait) <= 200),
  leaning text check (leaning in ('for', 'either', 'against')),
  changed_at timestamptz not null,
  revision int not null,
  primary key (account_id, trait)
);
