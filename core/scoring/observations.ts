import type { Transaction } from "../db/client.ts";
import { type Audience, type Source, SOURCES } from "../sources.ts";

/** The largest vote count that fits observations.vote_count (PostgreSQL integer). */
export const MAX_VOTES = 2_147_483_647;

/** What a source says about a game for one side. How to read its numbers stands in its entry. */
export interface Observation {
  gameId: number;
  audience: Audience;
  /** What was rated at the source: an IGDB game id, a Steam app id or a Wikidata item. */
  subject: string;
  /** The rating, or how many votes are positive. */
  rawValue: number;
  voteCount: number;
  url: string;
  details?: Record<string, unknown>;
}

export interface Subject {
  gameId: number;
  subject: string;
  /** When the answer covers just one side, leave the other side untouched. */
  only?: Audience;
}

/**
 * Stores what a source says right now about the given subjects. A value that
 * is unchanged is only confirmed. A changed one ends the old observation and
 * adds a new one, and one the source no longer publishes is ended.
 */
export async function recordObservations(
  tx: Transaction,
  source: Source,
  subjects: Subject[],
  observations: Observation[],
  at: Date,
): Promise<void> {
  if (subjects.length === 0) return;
  const { scale } = SOURCES[source].votes;
  const said = observations.map((entry) => ({
    game_id: entry.gameId,
    audience: entry.audience,
    subject: entry.subject,
    measure: scale === "share" ? "positive-share" : "rating",
    raw_value: entry.rawValue,
    scale_max: scale === "share" ? entry.voteCount : scale,
    vote_count: entry.voteCount,
    url: entry.url,
    details: entry.details ?? {},
  }));
  const asked = subjects.map((entry) => ({ game_id: entry.gameId, subject: entry.subject, audience: entry.only ?? null }));
  await tx`
    with said as (
      select * from jsonb_to_recordset(${tx.json(said)}) as s(
        game_id int, audience text, subject text, measure text, raw_value double precision,
        scale_max double precision, vote_count int, url text, details jsonb)
    ), asked as (
      select * from jsonb_to_recordset(${tx.json(asked)}) as a(game_id int, subject text, audience text)
    ), confirmed as (
      update observations o set confirmed_at = ${at}::timestamptz, url = s.url
      from said s
      where o.ended_at is null and o.source = ${source}
        and o.game_id = s.game_id and o.audience = s.audience and o.subject = s.subject
        and (o.measure, o.raw_value, o.scale_max, o.vote_count, o.details)
          = (s.measure, s.raw_value, s.scale_max, s.vote_count, s.details)
      returning o.id
    )
    update observations o set
      ended_at = ${at}::timestamptz,
      ended_reason = case
        when exists (
          select from said s
          where s.game_id = o.game_id and s.audience = o.audience and s.subject = o.subject
        ) then 'changed'
        else 'no longer published'
      end
    where o.ended_at is null and o.source = ${source}
      and exists (
        select from asked a where a.game_id = o.game_id and a.subject = o.subject
          and (a.audience is null or a.audience = o.audience)
      )
      and o.id not in (select id from confirmed)`;
  await tx`
    insert into observations (
      game_id, source, audience, subject, measure, raw_value, scale_max, vote_count, url, details,
      observed_at, confirmed_at)
    select game_id, ${source}, audience, subject, measure, raw_value, scale_max, vote_count, url, details,
      ${at}::timestamptz, ${at}::timestamptz
    from jsonb_to_recordset(${tx.json(said)}) as s(
      game_id int, audience text, subject text, measure text, raw_value double precision,
      scale_max double precision, vote_count int, url text, details jsonb)
    on conflict (game_id, source, audience, subject) where ended_at is null do nothing`;
}
