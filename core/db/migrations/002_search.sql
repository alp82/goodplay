-- For levenshtein_less_equal.
create extension if not exists fuzzystrmatch;

-- Every word in the names games are found by, to look up what a misspelled one was meant to be.
create table search_words (
  word text primary key,
  names int not null,
  -- Of the best known game that has the word in one of its names.
  popularity int not null
);

-- Few games have a combined score, so a lowest score narrows the catalog more than any other filter.
create index catalog_combined on catalog (combined) where combined is not null;

create index catalog_year on catalog (release_year);
