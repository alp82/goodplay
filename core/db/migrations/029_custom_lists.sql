-- Independent revisions let a device send a single edited list. Catalog rebuilds
-- never touch it. A null book is a deletion, retained for offline devices.
create table account_collections (
  account_id text not null references accounts(id) on delete cascade,
  list_id uuid not null,
  revision integer not null check (revision > 0),
  changed_at timestamptz not null default now(),
  book jsonb,
  -- Count JSON bytes before storage compression, including on backup restore.
  book_bytes integer generated always as (coalesce(octet_length(book::text), 0)) stored,
  -- Recent accepted edits let an offline device recognise a lost reply.
  receipts uuid[] not null default '{}' check (cardinality(receipts) <= 32),
  public_key text unique,
  blocked boolean not null default false,
  primary key (account_id, list_id),
  check (public_key is null or (book is not null and not blocked))
);
