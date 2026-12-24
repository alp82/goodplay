import { ADDON_TYPES } from "../catalog/foldings.ts";
import { normalizeName } from "../catalog/names.ts";
import { mainNameIn } from "../catalog/same-game.ts";
import type { Database, Fragment } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import { heldVotes, sureIds } from "../matching/counts.ts";
import type { Miss } from "./games.ts";
import { readPlatformYears } from "./lists.ts";

/** What a program can see is wrong, without knowing the games. */
export interface Fault {
  key: string;
  count: number;
  /** The best known of them. */
  examples: Miss[];
}

const EXAMPLES = 5;
/** From here on a game is known well enough that a gap in what we know of it matters. About 11,000 are. */
const KNOWN = 5;
const PROMINENT = 100;
/** The first ten pages of the highest scores. */
const HIGH_UP = 240;

/**
 * Each finds rows of the catalog `c`, and may say what is wrong with one.
 * They count what is there. `limits.ts` says how much of it is too much.
 */
export async function findFaults(sql: Database): Promise<Fault[]> {
  const count = (key: string, from: Fragment, why: Fragment = sql`''`): Promise<Fault> => counted(sql, key, from, why);
  const platformYears = sql.json(readPlatformYears() as never);
  return Promise.all([
    count("twice", sql`
      (
        select game_id, min(first) as first from (
          select c.game_id, min(c.game_id) over (partition by s.normalized, c.release_year, gc.company_id) as first
          from search_names s join catalog c using (game_id) join game_companies gc on gc.game_id = c.game_id and gc.developer
          where s.kind = 'name' and c.type_id <> ${GAME_TYPE.mod} and c.release_year is not null
        ) alike where first < game_id group by game_id
      ) twin join catalog c using (game_id)`, sql`'the same name, year and developer as ' || twin.first`),
    packages(sql),
    count("addon", sql`catalog c where c.type_id = any(${ADDON_TYPES}::int[])`, sql`'nobody says what it belongs to'`),
    count("no-year", sql`catalog c where c.release_year is null`),
    count("known-no-year", sql`catalog c where c.release_year is null and c.popularity >= ${KNOWN}`),
    count("no-cover", sql`catalog c where c.cover_image_id is null`),
    count("known-no-cover", sql`catalog c where c.cover_image_id is null and c.popularity >= ${KNOWN}`),
    count("too-early", sql`
      catalog c join lateral (
        select min(first.year) as year
        from unnest(c.platform_ids) platform left join jsonb_to_recordset(${platformYears}) as first(platform int, year int) using (platform)
        having bool_and(first.year is not null)
      ) first on c.release_year < first.year`, sql`'out in ' || c.release_year || ', on nothing older than ' || first.year`),
    count("steam-twice", sql`
      (
        select substring(w.url from 'store[.]steampowered[.]com/app/([0-9]+)') as app, coalesce(f.main_game_id, w.game_id) as game_id
        from websites w left join foldings f on f.game_id = w.game_id
        where w.url like '%store.steampowered.com/app/%'
        group by 1, 2
      ) page join catalog c using (game_id) join ${sureIds(sql, "steam")} e on e.external_id = page.app
      left join foldings fe on fe.game_id = e.game_id
      where coalesce(fe.main_game_id, e.game_id) <> c.game_id`, sql`'app ' || page.app || ' is of game ' || e.game_id`),
    count("few-votes", sql`
      (select * from catalog where not erotic and score_rank is not null order by score_rank desc, popularity desc, game_id limit ${HIGH_UP}) c
      where c.critic_votes < 10 and c.player_votes < 200`, sql`c.critic_votes || ' critics and ' || c.player_votes || ' players'`),
    count("script", sql`catalog c where c.name !~ '[A-Za-z0-9]' and c.name ~ '[[:alpha:]]'`),
    count("prominent", sql`
      catalog c where c.popularity >= ${PROMINENT} and not c.erotic and (
        c.cover_image_id is null or cardinality(c.genre_ids) = 0 or cardinality(c.platform_ids) = 0
        or not exists (select from game_companies gc where gc.game_id = c.game_id))`),
    // A wrong match would give an unknown game the votes of a famous one. Wikidata says independently which app is whose.
    count("steam-unconfirmed", sql`
      catalog c join games g on g.id = c.game_id
      left join (select game_id, sum(vote_count) as votes from ${heldVotes(sql)} held where source = 'igdb' group by game_id) v on v.game_id = c.game_id
      where c.popularity >= ${PROMINENT} and g.hypes + coalesce(v.votes, 0) < 10
        and not exists (
          select from ${sureIds(sql, "wikidata")} w join wikidata_items i on i.item = w.external_id
          join ${sureIds(sql, "steam")} s on s.game_id = w.game_id and s.external_id = any(i.steam_ids)
          where w.game_id = c.game_id)`),
    count("early-score", sql`catalog c where c.release_date > now() and c.score_rank is not null`, sql`'out ' || c.release_label`),
    count("wikidata", sql`
      ${sureIds(sql, "wikidata")} e join wikidata_items i on i.item = e.external_id join catalog c on c.game_id = e.game_id
      where abs(i.release_year - c.release_year) > 1
        and not exists (select from wikidata_names n where n.item = i.item and lower(n.name) = lower(c.name))`,
      sql`'like ' || i.label || ' (' || i.release_year || ', ' || i.item || ')'`),
  ]);
}

async function counted(sql: Database, key: string, from: Fragment, why: Fragment): Promise<Fault> {
  const rows = await sql<(Miss & { total: number })[]>`
    select c.name || ' (' || coalesce(c.release_year::text, '?') || ', ' || c.game_id || ')' as what, ${why} as why, count(*) over ()::int as total
    from ${from} order by c.popularity desc, c.game_id limit ${EXAMPLES}`;
  return { key, count: rows[0]?.total ?? 0, examples: rows.map((row) => ({ what: row.what, why: row.why })) };
}

/** Editions and add-ons that have a page of their own, though their name says which game they belong to. */
async function packages(sql: Database): Promise<Fault> {
  const listed = await sql<{ name: string; popularity: number }[]>`
    select name, popularity from catalog where type_id in (${GAME_TYPE.main}, ${GAME_TYPE.bundle}) order by popularity desc, game_id`;
  const names = new Set(listed.map(({ name }) => normalizeName(name)));
  const found = listed.flatMap(({ name }) => {
    const main = mainNameIn(name)?.main;
    return main !== undefined && names.has(main) ? [{ what: name, why: "" }] : [];
  });
  return { key: "package", count: found.length, examples: found.slice(0, EXAMPLES) };
}
