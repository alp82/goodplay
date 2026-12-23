-- Two parts of a Steam app's reviews: those of the last 90 days, and those of people who play it mostly on a Steam Deck.
-- Only the last answer is kept. Neither is part of a score, because the totals in observations have them already.
create table steam_extras (
  app_id text primary key,
  recent_positive int,
  recent_votes int,
  deck_positive int,
  deck_votes int,
  asked_at timestamptz not null,
  check (recent_positive between 0 and recent_votes and deck_positive between 0 and deck_votes)
);
comment on column steam_extras.recent_votes is 'Null when Steam named as many as all reviews together: the app is new there, or the question was ignored';
