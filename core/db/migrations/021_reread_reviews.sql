-- Old rows cannot tell us what was in the reviewer's footnotes.
-- The usual Wikipedia queue replaces them a batch at a time.
update wikipedia_articles set read_revision = null where read_revision is not null;
