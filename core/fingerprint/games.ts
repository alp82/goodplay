import type { Fragment, Queryable, Transaction } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";

/** The same game again, in another form. Editions and add-ons are already folded in the catalog. */
const OTHER_FORMS = [GAME_TYPE.port, GAME_TYPE.remaster, GAME_TYPE.expandedGame];

/** More than any popularity. */
const JUDGED = 1_000_000_000;

export interface Relations {
  popularity: Map<number, number>;
  /** A port, remaster or expanded game, and the game it is a form of. */
  forms: { game: number; of: number }[];
  bundles: { bundle: number; holds: number }[];
}

/**
 * Finds the game that is judged for all forms of it. That is the best known
 * one, because IGDB often files the famous form under an obscure original:
 * "Mega Man 2" belongs to "Rockman 2: Dr. Wily no Nazo" there. A bundle goes to
 * the best known game in it, unless the bundle is better known than all of them,
 * as a collection of small games can be.
 */
export function chooseJudged({ popularity, forms, bundles }: Relations): Map<number, number> {
  const parents = new Map<number, number>();
  const top = (game: number): number => {
    const parent = parents.get(game);
    return parent === undefined ? game : top(parent);
  };
  const known = (game: number) => popularity.get(game) ?? 0;
  const better = (a: number, b: number) => (known(a) > known(b) || (known(a) === known(b) && a < b) ? a : b);
  for (const { game, of } of forms) {
    const [a, b] = [top(game), top(of)];
    if (a === b) continue;
    const judged = better(a, b);
    parents.set(judged === a ? b : a, judged);
  }
  const contents = Map.groupBy(bundles, ({ bundle }) => bundle);
  for (const [bundle, held] of contents) {
    const best = held.map(({ holds }) => top(holds)).filter((game) => game !== bundle).reduce<number | null>((a, b) => (a === null ? b : better(a, b)), null);
    if (best !== null && known(best) >= known(bundle) && top(bundle) === bundle) parents.set(bundle, best);
  }
  return new Map([...parents.keys()].map((game) => [game, top(game)]));
}

/**
 * Works out which game is judged for each port, remaster and bundle of the
 * catalog, and stores it. A game that has an answer goes on being the judged
 * one: a port that gets better known than it would take the fingerprint away
 * from both.
 */
export async function rebuildFamilies(tx: Transaction, now: Date): Promise<void> {
  const forms = await tx<{ game: number; of: number }[]>`
    select c.game_id as game, coalesce(f.main_game_id, p.id) as of
    from catalog c
    join games g on g.id = c.game_id
    join games p on p.igdb_id = g.parent_igdb_id
    left join foldings f on f.game_id = p.id
    join catalog main on main.game_id = coalesce(f.main_game_id, p.id)
    where c.type_id = any(${OTHER_FORMS}::int[]) and main.type_id <> ${GAME_TYPE.mod} and main.game_id <> c.game_id
    order by c.game_id`;
  const bundles = await tx<{ bundle: number; holds: number }[]>`
    select distinct b.game_id as bundle, coalesce(f.main_game_id, l.game_id) as holds
    from catalog b
    join games g on g.id = b.game_id
    join game_links l on l.kind = 'bundle' and l.target_igdb_id = g.igdb_id
    left join foldings f on f.game_id = l.game_id
    join catalog held on held.game_id = coalesce(f.main_game_id, l.game_id)
    where b.type_id = ${GAME_TYPE.bundle}
    order by bundle, holds`;
  const involved = [...new Set([...forms.flatMap((row) => [row.game, row.of]), ...bundles.flatMap((row) => [row.bundle, row.holds])])];
  // A form that isn't out yet can't speak for one that is.
  const known = await tx<{ id: number; popularity: number }[]>`
    select game_id as id, case when ${isOut(tx, now)} then popularity else -1 end
      + case when exists (select from fingerprint_answers a where a.game_id = c.game_id) then ${JUDGED} else 0 end as popularity
    from catalog c where game_id = any(${involved}::int[])`;
  const judged = chooseJudged({ popularity: new Map(known.map((row) => [row.id, row.popularity])), forms, bundles });
  await tx`delete from fingerprint_families`;
  await tx`
    insert into fingerprint_families (game_id, judged_game_id)
    select * from unnest(${[...judged.keys()]}::int[], ${[...judged.values()]}::int[])`;
}

/**
 * Lines up the best known games for a list. Games that aren't out yet can't be
 * judged, and erotic ones are left out as on the start page. Repeating it with
 * other numbers changes the queue and leaves every answer in place.
 */
export async function fillQueue(
  tx: Transaction,
  options: { version: string; games: number; twice: number; now: Date },
): Promise<number> {
  const { version, games, twice, now } = options;
  await tx`delete from fingerprint_queue where version = ${version}`;
  const rows = await tx`
    insert into fingerprint_queue (version, game_id, position, answers_wanted)
    select ${version}, game_id, position, case when position <= ${twice} then 2 else 1 end
    from (${lineUp(tx, now)}) lined_up
    where position <= ${games}`;
  return rows.count;
}

/** All games that can be judged, with their place by popularity. */
export const lineUp = (sql: Queryable, now: Date): Fragment => sql`
  select c.game_id, row_number() over (order by c.popularity desc, c.game_id)::int as position
  from catalog c
  where not exists (select from fingerprint_families f where f.game_id = c.game_id) and not c.erotic and ${isOut(sql, now)}`;

/** Old games without a date are out when somebody has voted on them. */
const isOut = (sql: Queryable, now: Date) => sql`
  (c.release_date <= ${now}::date or (c.release_date is null and c.critic_votes + c.player_votes > 0))`;
