-- IGDB merges a game that it had twice into the other one. Our address of the first then leads to the second.
alter table games add column became_igdb_id int;
comment on column games.became_igdb_id is 'The game of IGDB that this one was merged into, from IGDB''s reports of duplicates';
