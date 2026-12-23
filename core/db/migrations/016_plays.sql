-- With whom a game can be played, in the few wishes that people have: `two-online`, or `perhaps-two-online` when others
-- can join and nobody says where or how many. Calculated from `ways_to_play` by core/catalog/ways.ts.
alter table catalog add column plays text[] not null default '{}';
create index catalog_plays on catalog using gin (plays);
