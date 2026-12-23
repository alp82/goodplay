-- The awards that games won, from Wikidata. Which ones we ask for, and what they are called, stands in core/wikidata/award-list.ts.
create table wikidata_awards (
  item text not null references wikidata_items on delete cascade,
  award text not null,
  year smallint not null,
  primary key (item, award, year)
);
comment on column wikidata_awards.award is 'The award''s own item: "The Game Awards, Game of the Year"';
comment on column wikidata_awards.year is 'When it was given, which is often the year after the game came out';
