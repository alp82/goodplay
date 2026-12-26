-- Passing permissions only. A backup must never sign an app back in.
create table account_clients (
  id text primary key,
  origin text not null,
  name text not null,
  redirects text[] not null,
  method text not null,
  secret_hash text,
  expires_at timestamptz not null default now() + interval '1 day'
);
create index account_clients_expiry on account_clients(expires_at);
create table account_requests (
  cookie_hash text primary key,
  client text not null references account_clients on delete cascade,
  redirect text not null,
  challenge text not null,
  state text,
  scopes text[] not null,
  expires_at timestamptz not null default now() + interval '30 minutes'
);
create index account_requests_client on account_requests(client);
create table account_grants (
  id text primary key,
  account_id text not null references accounts on delete cascade,
  client text not null references account_clients on delete cascade,
  scopes text[] not null,
  redirect text not null,
  challenge text not null,
  code_hash text not null unique,
  code_until timestamptz not null default now() + interval '2 minutes',
  family text not null unique,
  previous_hash text,
  retry_until timestamptz,
  retry_salt text,
  access_hash text unique,
  access_until timestamptz,
  refresh_hash text unique,
  expires_at timestamptz not null default now() + interval '2 minutes',
  unique(account_id, client)
);
create index account_grants_client on account_grants(client);
create table account_batches (
  grant_id text not null references account_grants on delete cascade,
  batch text not null,
  digest text not null,
  receipt jsonb not null,
  expires_at timestamptz not null default now() + interval '24 hours',
  primary key(grant_id, batch)
);
create index account_batches_expiry on account_batches(expires_at);
