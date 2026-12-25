-- Where somebody is with a game, apart from what they think of it. "Want to play" stood among the
-- verdicts before. It is a state now, and stays there as a mark for a game without an opinion:
-- the version before this one reads and writes nothing else.

-- The last word about each game, in the same way as in account_verdicts.
create table account_states (
  account_id text not null references account_lists on delete cascade,
  game_id int not null check (game_id > 0),
  state text check (state in ('want', 'playing', 'finished', 'stopped', 'played')),
  said_at timestamptz not null,
  changed_at timestamptz not null,
  revision int not null,
  primary key (account_id, game_id)
);
-- For the site, whose own rights core/db/rights.ts gives. When upkeep goes back to the version before this one, that
-- takes them away, because it doesn't know the table, and a site that knows it could write no list any more. Nobody
-- else can log in to the database of a server.
grant select, insert, update, delete on account_states to public;
comment on column account_verdicts.verdict is 'The opinion. "want" is a mark for older versions, and account_states counts (core/accounts/marks.ts)';

-- The version before this one still runs while this one starts, and somebody may go back to it.
-- Whatever it says about "want to play" gets into account_states here. A version that knows states
-- says so with "goodplay.states" and does it by itself. It runs as its owner, because that version
-- has no right to the new table.
create function account_states_follow() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  stood account_states;
  word text := new.verdict;
begin
  if current_setting('goodplay.states', true) = 'known' then return new; end if;
  if tg_op = 'DELETE' then
    -- Everything was forgotten, or the list was too long. This comes after it, so nothing waits for an answer.
    delete from account_states where account_id = old.account_id and game_id = old.game_id and state = 'want';
    return null;
  end if;
  -- An insert that meets a row goes on as an update of it.
  if tg_op = 'INSERT' and exists (select from account_verdicts where account_id = new.account_id and game_id = new.game_id) then return new; end if;
  select * into stood from account_states where account_id = new.account_id and game_id = new.game_id;
  if word = 'want' then
    if stood.changed_at > new.changed_at then
      if stood.state is distinct from 'want' then new.verdict := null; end if;
      return new;
    end if;
    insert into account_states values (new.account_id, new.game_id, word, new.said_at, new.changed_at, new.revision)
    on conflict (account_id, game_id) do update set state = excluded.state, said_at = excluded.said_at, changed_at = excluded.changed_at, revision = excluded.revision;
  elsif stood.state = 'want' then
    if word is null and (stood.changed_at > new.changed_at or (tg_op = 'UPDATE' and old.verdict <> 'want')) then
      -- It took back the opinion, and never saw that they want to play it once more.
      new.verdict := 'want';
      new.said_at := stood.said_at;
    elsif stood.changed_at <= new.changed_at then
      update account_states set state = null, said_at = new.said_at, changed_at = new.changed_at, revision = new.revision where account_id = new.account_id and game_id = new.game_id;
    end if;
  end if;
  return new;
end $$;
create trigger account_states_follow before insert or update on account_verdicts for each row execute function account_states_follow();
create trigger account_states_follow_gone after delete on account_verdicts for each row execute function account_states_follow();

insert into account_states (account_id, game_id, state, said_at, changed_at, revision)
select account_id, game_id, verdict, said_at, changed_at, revision from account_verdicts where verdict = 'want';
