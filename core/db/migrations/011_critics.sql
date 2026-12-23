-- English Wikipedia's articles with a table of reviews, and what stands in it.
create table wikipedia_articles (
  page_id int primary key,
  title text not null,
  -- The article's item on Wikidata, which leads to our game.
  item text,
  listed_revision bigint not null,
  read_revision bigint,
  read_at timestamptz,
  removed_at timestamptz
);
comment on column wikipedia_articles.listed_revision is 'The version in the last list. The article is due when read_revision differs';
comment on column wikipedia_articles.removed_at is 'When the article was gone, or its table';
create index wikipedia_articles_item on wikipedia_articles (item);
create index wikipedia_articles_due on wikipedia_articles (page_id) where removed_at is null and read_revision is distinct from listed_revision;

create table wikipedia_reviews (
  page_id int not null references wikipedia_articles on delete cascade,
  position smallint not null,
  reviewer text not null,
  score text not null,
  url text,
  primary key (page_id, position)
);
comment on table wikipedia_reviews is 'One row for each magazine. Never one that collects reviews, such as Metacritic, GameRankings or OpenCritic';
comment on column wikipedia_reviews.score is 'As written: "8.4/10", "32/40" or "B+". What it is worth is decided in a rebuild';

-- When all articles were listed, so that a stopped run goes on instead of listing again.
create table wikipedia_lists (
  listed_at timestamptz primary key,
  articles int not null
);

-- The same from Wikidata, which knows some magazines that Wikipedia's tables leave out.
create table wikidata_reviews (
  item text not null references wikidata_items on delete cascade,
  position smallint not null,
  reviewer text not null,
  score text not null,
  url text,
  primary key (item, position)
);

alter table observations drop constraint observations_source_check;
alter table observations add constraint observations_source_check check (source in ('igdb', 'steam', 'wikipedia'));
comment on column observations.subject is 'What was rated at the source: an IGDB game id, a Steam app id or a Wikidata item';
