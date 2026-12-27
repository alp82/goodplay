import type { Transaction } from "../db/client.ts";
import { sureIds } from "../matching/counts.ts";
import { ageOf } from "./reader.ts";

/** From which age a game can be. The boards draw their lines elsewhere, and a filter needs the same ones for all games. */
const STEPS = [0, 6, 12, 16, 18];
/**
 * Ages between two steps belong to the higher one, so that no child gets a game
 * too early. Not so for these: PEGI's 3 and 7 are the USK's 0 and 6, and of
 * the 5,000 American games "from 13" that the USK has rated too, 70% are from
 * 12 or less.
 */
const SAME_AS = new Map([[3, 0], [7, 6], [13, 12]]);
/** Whose word counts first: they have rated the most games. The others are only heard about games that none of these has rated. */
const FIRST_BOARDS = ["USK", "PEGI", "ESRB"];
/** Australia's "Parental guidance" names no age. Half of those games are from 12 at the USK. */
const WITHOUT_AGE = new Map([["ACB PG", 12]]);

/** The step for what stands on a box, or null for a sign that says nothing about an age. */
export function stepOf(board: string, sign: string): number | null {
  const age = WITHOUT_AGE.get(`${board} ${sign}`) ?? ageOf(board, sign);
  if (age === null) return null;
  return SAME_AS.get(age) ?? STEPS.find((step) => step >= age) ?? STEPS.at(-1)!;
}

/**
 * Says for each game from which age it is, in `known_ages`, which lives as long
 * as the transaction. Of several boards the one in the middle counts, and of
 * two the stricter one: the boards agree on most games, and where one is far
 * off it is alone. Editions and ports count, and where a board has rated
 * several of them its strictest word does. Steam is asked last.
 */
export async function collectAges(tx: Transaction): Promise<void> {
  const signs = await tx<{ id: number; board: string; sign: string }[]>`
    select rating.id, board.name as board, rating.name as sign from terms rating
    join terms board on board.kind = 'age-board' and board.id = (rating.details->>'organization')::int
    where rating.kind = 'age-rating'`;
  const steps = signs.map(({ id, board, sign }) => ({ id, board, step: stepOf(board, sign) })).filter(({ step }) => step !== null);
  await tx`
    create temp table known_ages on commit drop as
    with forms as (
      select g.id, coalesce(f.main_game_id, g.id) as game_id, g.age_rating_ids from games g left join foldings f on f.game_id = g.id
      where g.removed_at is null and f.kind is distinct from 'addon'
    ), boards as (
      select game_id, board, board = any(${FIRST_BOARDS}::text[]) as is_first, max(step) as step
      from forms, unnest(age_rating_ids) sign join jsonb_to_recordset(${tx.json(steps)}) as s(id int, board text, step smallint) on s.id = sign
      group by game_id, board
    ), middles as (
      select distinct on (game_id) game_id, (array_agg(step order by step))[count(*) / 2 + 1] as age
      from boards group by game_id, is_first order by game_id, is_first desc
    ), steam as (
      select forms.game_id, max(s.age) as age
      from forms join ${sureIds(tx, "steam")} e on e.game_id = forms.id join steam_store s on s.app_id = e.external_id
      where s.age is not null group by forms.game_id
    )
    select game_id, coalesce(middles.age, steam.age) as age from middles full join steam using (game_id)`;
  await tx`create unique index on known_ages (game_id)`;
  await tx`analyze known_ages`;
}
