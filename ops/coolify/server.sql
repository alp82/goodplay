-- What the superuser of the database on a server does. `npm run online` runs it each time, and what is right already stays.
-- It hands in two passwords when there are new ones. No program logs in as the superuser, and it never asks one of our
-- tables for anything: what a copy from elsewhere brought along would then run with its rights.
\set ON_ERROR_STOP on
\set QUIET on

-- One database takes the place of another in one go. Should ours be missing all the same, the one that was replaced last is the best there is.
select format('alter database %I rename to goodplay', max(datname)) from pg_database
  where datname ~ '^goodplay_before_[0-9_]+$' and not exists (select from pg_database where datname = 'goodplay') having max(datname) is not null \gexec
select 'create database goodplay' where not exists (select from pg_database where datname = 'goodplay') \gexec
alter database goodplay allow_connections true;

-- Both logins and their passwords, or nothing: `npm run online` has written them down before this.
begin;
-- Upkeep and migrations. It owns the database and everything in it.
select 'create role goodplay_owner' where to_regrole('goodplay_owner') is null \gexec
alter role goodplay_owner login nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
-- The site and its workers. What they may do with each table is in core/db/rights.ts, and every migration sees to it.
select 'create role goodplay_site' where to_regrole('goodplay_site') is null \gexec
alter role goodplay_site login nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
\if :{?owner_password}
alter role goodplay_owner password :'owner_password';
alter role goodplay_site password :'site_password';
\endif
commit;
\if :{?owner_password}
-- A password that got out is no use any more, but whoever came in with it would stay.
select pg_terminate_backend(pid) from pg_stat_activity where usename in ('goodplay_owner', 'goodplay_site') \g /dev/null
\endif

alter database goodplay owner to goodplay_owner;
revoke all on database goodplay, postgres, template1 from public;
grant connect on database goodplay to goodplay_site;

-- For a server with 2 cores that gives the database 1.5 GB.
alter system set shared_buffers = '384MB';
alter system set effective_cache_size = '1GB';
alter system set maintenance_work_mem = '128MB';
alter system set work_mem = '16MB';
alter system set max_wal_size = '2GB';
alter system set random_page_cost = 1.1;
alter system set max_connections = 40;
-- What a failed query says can hold somebody's address: "Key (email)=(…) already exists".
alter system set log_error_verbosity = 'terse';
alter system set log_min_error_statement = 'panic';
select pg_reload_conf() \g /dev/null
