-- Which sources there are stands in core/sources.ts alone. A list here as well would be forgotten with the next one.
alter table observations drop constraint observations_source_check;
comment on column observations.source is 'One of core/sources.ts that has votes';
