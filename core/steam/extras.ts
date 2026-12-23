import type { Database, Queryable } from "../db/client.ts";
import { heldVotes } from "../scoring/votes.ts";
import type { ReviewPart, SteamAnswer } from "./client.ts";

const DAY = 24 * 60 * 60 * 1000;
export const RECENT_DAYS = 90;
/** With fewer reviews in all, hardly any game has enough lately or on the Steam Deck. */
const WORTH_ASKING_FROM = 200;
const ASK_EVERY = 7 * DAY;
/** Older numbers are no longer about the last 90 days. */
const GOOD_FOR = 30;
/** As many as the total needs to count for a score. */
const FEWEST_SHOWN = 10;
/** Apps between two looks at the totals that are due, so that neither waits for the first round of the other. */
const AT_ONCE = 250;

export interface AppWithExtras {
  appId: string;
  /** All its reviews that we know of. */
  votes: number;
}

/** Apps whose last answer is a week old, or that have none, the most reviewed first. */
export const dueExtras = (sql: Queryable, now: Date, except: string[] = []): Promise<AppWithExtras[]> => sql<AppWithExtras[]>`
  select o.subject as "appId", o.vote_count as votes
  from observations o
  join external_ids e on e.game_id = o.game_id and e.source = 'steam' and e.external_id = o.subject and e.decision = 'verified'
  join games g on g.id = o.game_id and g.removed_at is null
  left join steam_extras x on x.app_id = o.subject
  where o.source = 'steam' and o.ended_at is null and o.vote_count >= ${WORTH_ASKING_FROM}
    and (x.asked_at is null or x.asked_at <= ${new Date(now.getTime() - ASK_EVERY)}) and o.subject <> all(${except}::text[])
  order by o.vote_count desc, o.subject limit ${AT_ONCE}`;

export const lastDays = (now: Date): ReviewPart => ({ from: new Date(now.getTime() - RECENT_DAYS * DAY), to: now });

export async function storeExtras(sql: Database, app: AppWithExtras, recent: SteamAnswer, deck: SteamAnswer, at: Date): Promise<void> {
  const [lately, onDeck] = [partOf(recent, app.votes), partOf(deck, app.votes)];
  await sql`
    insert into steam_extras (app_id, recent_positive, recent_votes, deck_positive, deck_votes, asked_at)
    values (${app.appId}, ${lately.positive}, ${lately.votes}, ${onDeck.positive}, ${onDeck.votes}, ${at})
    on conflict (app_id) do update set
      recent_positive = excluded.recent_positive, recent_votes = excluded.recent_votes,
      deck_positive = excluded.deck_positive, deck_votes = excluded.deck_votes, asked_at = excluded.asked_at`;
}

/** Steam answers a question about a part that it doesn't understand with all reviews. As many as that are no part. */
function partOf(answer: SteamAnswer, all: number): { positive: number | null; votes: number | null } {
  if (answer.kind !== "totals") return { positive: 0, votes: 0 };
  const votes = answer.positive + answer.negative;
  return votes >= all ? { positive: null, votes: null } : { positive: answer.positive, votes };
}

export interface SharePositive {
  positive: number;
  votes: number;
}

export interface SteamExtras {
  recent: SharePositive | null;
  deck: SharePositive | null;
}

/** What to show beside the total of a game, over all of its apps. */
export async function readExtras(sql: Queryable, gameId: number): Promise<SteamExtras> {
  const [row] = await sql<[Record<"recentPositive" | "recentVotes" | "deckPositive" | "deckVotes", number>]>`
    select coalesce(sum(x.recent_positive), 0)::int as "recentPositive", coalesce(sum(x.recent_votes), 0)::int as "recentVotes",
      coalesce(sum(x.deck_positive), 0)::int as "deckPositive", coalesce(sum(x.deck_votes), 0)::int as "deckVotes"
    from ${heldVotes(sql)} votes join steam_extras x on x.app_id = votes.subject
    where votes.game_id = ${gameId} and votes.source = 'steam' and x.asked_at > now() - ${GOOD_FOR}::int * interval '1 day'`;
  const shown = (positive: number, votes: number) => (votes >= FEWEST_SHOWN ? { positive, votes } : null);
  return { recent: shown(row.recentPositive, row.recentVotes), deck: shown(row.deckPositive, row.deckVotes) };
}
