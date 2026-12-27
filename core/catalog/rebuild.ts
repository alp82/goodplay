import type { Queryable, Transaction } from "../db/client.ts";
import { EROTIC_KEYWORDS, EROTIC_THEME, GAME_STATUS } from "../igdb/terms.ts";
import { heldNames, heldVotes, sureIds } from "../matching/counts.ts";
import { collectAges } from "./ages.ts";
import { forgetWords } from "./known-words.ts";
import { countVotes, popularityOf } from "./popularity.ts";
import { firstRelease } from "./releases.ts";
import { normalizeName, sortName } from "./names.ts";

const BATCH = 10_000;

/**
 * Brings the catalog in line with the games, foldings and scores. Only rows that differ are written.
 * Which release counts depends on the day, so a planned one takes over in the first rebuild after it.
 */
export async function rebuildCatalog(tx: Transaction, today: Date): Promise<void> {
  await tx`create temp table listed (game_id int primary key, sort_name text not null) on commit drop`;
  let after = 0;
  for (;;) {
    const games = await tx<{ id: number; name: string }[]>`
      select g.id, coalesce(x.name, g.name) as name from games g left join corrections x on x.game_id = g.id
      where g.id > ${after} and g.removed_at is null
        and not exists (select from foldings f where f.game_id = g.id)
      order by g.id limit ${BATCH}`;
    if (games.length === 0) break;
    after = games.at(-1)!.id;
    const rows = games.map((game) => ({ game_id: game.id, sort_name: sortName(game.name) }));
    await tx`insert into listed select * from jsonb_to_recordset(${tx.json(rows)}) as r(game_id int, sort_name text)`;
  }
  await tx`analyze listed`;
  await tx`delete from catalog c where not exists (select from listed l where l.game_id = c.game_id)`;
  await collectAges(tx);
  await tx`
    insert into catalog
    select g.id, coalesce(x.name, g.name), l.sort_name, case when x.name is null then g.slug else replace(l.sort_name, ' ', '-') end, g.type_id, g.cover_image_id,
      coalesce(make_date(said.year, 1, 1), r.date), case when said.year is not null then 'year' else coalesce(r.precision, 'unknown') end,
      coalesce(said.year::text, r.label), coalesce(said.year, extract(year from r.date)::smallint),
      g.genre_ids, g.theme_ids, coalesce(ported.platform_ids, g.platform_ids), ${isErotic(tx)},
      ${popularityOf(tx)},
      ${scoreColumns(tx)},
      -- Whom one plays with is worked out from the new catalog, so until then it stays as it was.
      coalesce(before.plays, '{}'),
      case when ${isErotic(tx)} then 18 else ages.age end
    from listed l
    join games g on g.id = l.game_id
    left join catalog before on before.game_id = g.id
    left join corrections x on x.game_id = g.id
    left join lateral (
      ${firstRelease(tx, tx`g.id`, today)}
    ) r on true
    left join lateral (
      select coalesce(x.release_year, (${yearFromWikidata(tx, today)})) as year where x.release_year is not null or r.date is null
    ) said on true
    left join (${countVotes(tx, heldVotes(tx))}) v on v.game_id = g.id
    left join (
      select f.main_game_id, array_agg(distinct platform order by platform) as platform_ids
      from foldings f join games form on form.id in (f.game_id, f.main_game_id), unnest(form.platform_ids) platform
      where f.kind = 'port' group by f.main_game_id
    ) ported on ported.main_game_id = g.id
    left join game_scores s on s.game_id = g.id
    left join known_ages ages on ages.game_id = g.id
    on conflict (game_id) do update set
      name = excluded.name, sort_name = excluded.sort_name, slug = excluded.slug, type_id = excluded.type_id,
      cover_image_id = excluded.cover_image_id, release_date = excluded.release_date,
      release_precision = excluded.release_precision, release_label = excluded.release_label,
      release_year = excluded.release_year, genre_ids = excluded.genre_ids, theme_ids = excluded.theme_ids,
      platform_ids = excluded.platform_ids, erotic = excluded.erotic, popularity = excluded.popularity,
      score_state = excluded.score_state, combined = excluded.combined, critics = excluded.critics,
      players = excluded.players, score_rank = excluded.score_rank,
      critic_votes = excluded.critic_votes, player_votes = excluded.player_votes, age = excluded.age
    where catalog is distinct from excluded`;
  await countTerms(tx);
  await countGames(tx);
}

/** Whether the game `g` is erotic. */
const isErotic = (sql: Queryable) => sql`(${EROTIC_THEME} = any(g.theme_ids) or g.keyword_ids && ${EROTIC_KEYWORDS}::int[])`;

/**
 * The year that Wikidata has for a game `g` without any date on IGDB. Where both
 * have one, 91 of 100 are the same. A game that somebody follows isn't out yet, and
 * its year was a plan.
 */
const yearFromWikidata = (sql: Queryable, today: Date) => sql`
  select i.release_year from ${sureIds(sql, "wikidata")} e join wikidata_items i on i.item = e.external_id
  where e.game_id = g.id and i.release_year < ${today.getUTCFullYear()}
    and g.hypes = 0 and coalesce(g.status_id not in (${GAME_STATUS.cancelled}, ${GAME_STATUS.rumored}), true)
  limit 1`;

/** The score columns of the catalog, in order. A game nobody has rated has no row in game_scores. */
const scoreColumns = (sql: Queryable) => sql`
  coalesce(s.state, 'none'), s.combined, s.critics, s.players, s.rank,
  coalesce(s.critic_votes, 0), coalesce(s.player_votes, 0)`;

/** Copies new scores into the catalog without looking at anything else. */
export async function refreshCatalogScores(tx: Transaction, gameIds: number[]): Promise<void> {
  await tx`
    with prior as (
      select game_id, combined, critics, players from catalog where game_id = any(${gameIds}::int[]) for update
    ), changed as (
      update catalog c set
        (score_state, combined, critics, players, score_rank, critic_votes, player_votes) = (${scoreColumns(tx)})
      from prior p left join game_scores s on s.game_id = p.game_id
      where c.game_id = p.game_id
      returning c.erotic, c.combined, c.critics, c.players, p.combined as old_both, p.critics as old_critics, p.players as old_players
    ), delta as (
      select count(combined) - count(old_both) as both_change, count(critics) - count(old_critics) as critic_change,
        count(players) - count(old_players) as player_change from changed where not erotic
    )
    update catalog_counts set "both" = "both" + both_change, critics = critics + critic_change, players = players + player_change
    from delta where (both_change, critic_change, player_change) <> (0, 0, 0)`;
}

/** For the start page, which would otherwise count the whole catalog for every visitor. */
async function countGames(tx: Transaction): Promise<void> {
  await tx`
    update catalog_counts set (games, "both", critics, players) = (
      select count(*), count(combined), count(critics), count(players) from catalog where not erotic)`;
}

/** How many listed games carry each filterable term, so filters can leave out what leads nowhere. */
async function countTerms(tx: Transaction): Promise<void> {
  await tx`
    with counts as (
      select 'genre' as kind, id, count(*)::int as games from catalog, unnest(genre_ids) id group by id
      union all
      select 'theme', id, count(*)::int from catalog, unnest(theme_ids) id group by id
      union all
      select 'platform', id, count(*)::int from catalog, unnest(platform_ids) id group by id
    )
    update terms t set game_count = coalesce(c.games, 0)
    from terms own left join counts c on c.kind = own.kind and c.id = own.id
    where t.kind = own.kind and t.id = own.id and t.kind in ('genre', 'theme', 'platform')
      and t.game_count <> coalesce(c.games, 0)`;
}

/**
 * Collects every name a listed game can be found by. An edition's or add-on's
 * name leads to its main game.
 */
export async function rebuildSearchNames(tx: Transaction): Promise<void> {
  await tx`
    create temp table new_names (game_id int, source_game_id int, kind text, name text, normalized text) on commit drop`;
  let after = 0;
  for (;;) {
    const names = await tx<{ source_game_id: number; game_id: number; kind: string; name: string }[]>`
      ${heldNames(tx, tx`select id from games where id > ${after} and removed_at is null order by id limit ${BATCH}`)}`;
    if (names.length === 0) break;
    after = names.reduce((highest, row) => Math.max(highest, row.source_game_id), after);
    const rows = names.map((row) => ({ ...row, normalized: normalizeName(row.name) })).filter((row) => row.normalized);
    await tx`
      insert into new_names
      select * from jsonb_to_recordset(${tx.json(rows)}) as r(
        game_id int, source_game_id int, kind text, name text, normalized text)`;
  }
  // The same words can come from the game and from an edition. The game's own name is the one to show.
  await tx`
    create temp table best_names on commit drop as
    select distinct on (game_id, normalized) *
    from new_names
    order by game_id, normalized, array_position(array['name', 'alternative', 'folded'], kind), source_game_id, name`;
  await tx`create index on best_names (game_id, normalized)`;
  await tx`analyze best_names`;
  await tx`
    delete from search_names s
    where not exists (select from best_names b where b.game_id = s.game_id and b.normalized = s.normalized)`;
  await tx`
    insert into search_names (game_id, source_game_id, kind, name, normalized)
    select game_id, source_game_id, kind, name, normalized from best_names
    on conflict (game_id, normalized) do update set
      source_game_id = excluded.source_game_id, kind = excluded.kind, name = excluded.name
    where (search_names.source_game_id, search_names.kind, search_names.name)
      is distinct from (excluded.source_game_id, excluded.kind, excluded.name)`;
  await rebuildSearchWords(tx);
}

async function rebuildSearchWords(tx: Transaction): Promise<void> {
  await tx`
    create temp table new_words on commit drop as
    select word, count(*)::int as names, max(c.popularity) as popularity
    from search_names s join catalog c using (game_id), unnest(string_to_array(s.normalized, ' ')) word
    where length(word) between 3 and 33 and word !~ '^[0-9]+$'
    group by word`;
  await tx`create unique index on new_words (word)`;
  await tx`delete from search_words s where not exists (select from new_words n where n.word = s.word)`;
  await tx`
    insert into search_words select word, names, popularity from new_words
    on conflict (word) do update set names = excluded.names, popularity = excluded.popularity
    where (search_words.names, search_words.popularity) is distinct from (excluded.names, excluded.popularity)`;
  forgetWords();
}
