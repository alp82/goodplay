-- Who may do what in the database, for ops/online/online.sh. It hands in two passwords, and runs this on every "up".
-- The superuser "goodplay" is only for this file and for making the database. No program logs in as it, and
-- it never asks a table for anything: what a copy from elsewhere brought along would then run with its rights.
\set ON_ERROR_STOP on
\set QUIET on

-- Upkeep and migrations. It owns the database and everything in it.
select 'create role goodplay_owner' where to_regrole('goodplay_owner') is null \gexec
alter role goodplay_owner login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password :'owner_password';
-- The site and its workers. What they may do with each table is in core/db/rights.ts, and every migration sees to it.
select 'create role goodplay_site' where to_regrole('goodplay_site') is null \gexec
alter role goodplay_site login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password :'site_password';

alter database goodplay owner to goodplay_owner;
revoke all on database goodplay, postgres, template1 from public;
grant connect on database goodplay to goodplay_site;

-- A server from before these two has tables of the superuser. Each change waits for the pages that read the table, and they for it, so it is one at a time.
\connect goodplay
set search_path = pg_catalog;
select format('alter table public.%I owner to goodplay_owner', relname)
from pg_class where relnamespace = 'public'::regnamespace and relowner = 'goodplay'::regrole and relkind = 'r' \gexec
