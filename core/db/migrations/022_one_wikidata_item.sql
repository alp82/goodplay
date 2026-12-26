-- Keep the latest personal choice ahead of a rule, as in the match command.
with choices as (
  select id, row_number() over (
    partition by game_id order by (decided_by = 'person') desc nulls last, decided_at desc nulls last, id desc
  ) as place
  from external_ids where source = 'wikidata' and decision = 'verified'
)
update external_ids e set decision = 'rejected', reason = 'Another Wikidata item took its place'
from choices c where c.id = e.id and c.place > 1;

create unique index one_verified_wikidata_item on external_ids (game_id)
  where source = 'wikidata' and decision = 'verified';
