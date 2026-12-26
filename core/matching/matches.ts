import type { Queryable, Transaction } from "../db/client.ts";
import { UNKNOWN_TO_IGDB } from "../igdb/terms.ts";
import { entryOf, type MatchedSource, matchedSources, SOURCES } from "../sources.ts";

/**
 * Which id of a source is which game. Every decision in `external_ids` is
 * written here. A source only says what speaks for its ids, as a `Judge`, and
 * what a decision then counts for is in counts.ts.
 */
export type Decision = "candidate" | "verified" | "rejected";

export interface Judgement {
  decision: Decision;
  reason: string;
}

/** An id and a game that something speaks for, and whether they are the same. */
export interface Match extends Judgement {
  id: string;
  gameId: number;
}

/**
 * Judges everything that speaks for the ids of a source, with one game at most
 * for each. What it says about a claim that a person decided isn't heard.
 */
export type Judge = (tx: Transaction) => Promise<Match[]>;

/** What a person says about an id and a game. */
export interface PersonsDecision {
  source: MatchedSource;
  id: string;
  gameId: number;
  decision: "verified" | "rejected";
  reason: string;
  at: Date;
}

interface Standing extends Match {
  byPerson: boolean | null;
}

const AT_ONCE = 20_000;
const keyOf = ({ id, gameId }: Pick<Match, "id" | "gameId">) => `${gameId} ${id}`;
const givenAway = (source: MatchedSource) => `A person gave this ${SOURCES[source].matches.each} to another game`;

/** Decides on every id of a source again, and ends the votes that came through one we no longer rely on. */
export async function settleMatches(tx: Transaction, source: MatchedSource, judge: Judge, at: Date): Promise<void> {
  await letGo(tx, source, at);
  await holdAgain(tx, source, at);
  await store(tx, source, await judge(tx), at);
  await endLostVotes(tx, source, at);
}

/** A game that is gone from IGDB must not keep an id from the game it was merged into. What a person decided waits for its return. */
async function letGo(tx: Transaction, source: MatchedSource, at: Date): Promise<void> {
  await tx`
    update external_ids e set decision = 'candidate', reason = 'The game is gone from IGDB', decided_at = ${at}
    from games g
    where g.id = e.game_id and g.removed_at is not null and e.source = ${source} and e.decision = 'verified'`;
}

/** The game is back, and with it what a person decided. Whoever a rule gave the id to meanwhile has to let go first. */
async function holdAgain(tx: Transaction, source: MatchedSource, at: Date): Promise<void> {
  const back = await tx<{ row: number; id: string }[]>`
    select e.id as row, e.external_id as id from external_ids e join games g on g.id = e.game_id and g.removed_at is null
    where e.source = ${source} and e.decided_by = 'person' and e.decision = 'candidate'`;
  if (back.length === 0) return;
  await tx`
    update external_ids set decision = 'rejected', reason = ${givenAway(source)}, decided_at = ${at}
    where source = ${source} and external_id = any(${back.map(({ id }) => id)}::text[]) and decision = 'verified'`;
  await tx`
    update external_ids set decision = 'verified', reason = 'The game is back on IGDB', decided_at = ${at}
    where id = any(${back.map(({ row }) => row)}::int[])`;
}

/** Writes what differs from what stands, and never over a person's decision. */
async function store(tx: Transaction, source: MatchedSource, matches: Match[], at: Date): Promise<void> {
  const standing = await tx<Standing[]>`
    select external_id as id, game_id as "gameId", decision, reason, decided_by = 'person' as "byPerson" from external_ids where source = ${source}`;
  const before = new Map(standing.map((row) => [keyOf(row), row]));
  const claimed = new Set(matches.map(keyOf));
  // IGDB's import brings the ids that IGDB knows, and takes them away. The others are here only while something speaks for them.
  const dropped = UNKNOWN_TO_IGDB.includes(source) ? standing.filter((row) => !row.byPerson && !claimed.has(keyOf(row))) : [];
  const changed = matches.filter((match) => {
    const row = before.get(keyOf(match));
    return !row?.byPerson && !(row?.decision === match.decision && row.reason === match.reason);
  });
  for (const batch of batches(dropped)) {
    await tx`
      delete from external_ids e using jsonb_to_recordset(${tx.json(batch as never)}) as d(id text, "gameId" int)
      where e.source = ${source} and e.game_id = d."gameId" and e.external_id = d.id`;
  }
  // First everything that stops being verified: an id can be verified for one game at a time.
  const [verified, others] = [true, false].map((is) => changed.filter(({ decision }) => (decision === "verified") === is)) as [Match[], Match[]];
  for (const batch of [...batches(others), ...batches(verified)]) {
    await tx`
      insert into external_ids (game_id, source, external_id, url, decision, decided_by, reason, decided_at)
      select "gameId", ${source}, id, ${SOURCES[source].matches.page("")} || id, decision, 'rule', reason, ${at}
      from jsonb_to_recordset(${tx.json(batch as never)}) as m(id text, "gameId" int, decision text, reason text)
      on conflict (game_id, source, external_id) do update set
        decision = excluded.decision, decided_by = excluded.decided_by, reason = excluded.reason, decided_at = excluded.decided_at`;
  }
  // Everything that is calculated next goes through these rows.
  if (dropped.length + changed.length > 0) await tx`analyze external_ids`;
}

const batches = <T>(rows: T[]): T[][] =>
  Array.from({ length: Math.ceil(rows.length / AT_ONCE) }, (_, index) => rows.slice(index * AT_ONCE, (index + 1) * AT_ONCE));

/** Votes that came through an id count only for the game it is verified for. Returns the games that lost some. */
async function endLostVotes(tx: Transaction, source: MatchedSource, at: Date): Promise<number[]> {
  const { title, votes } = entryOf(source);
  if (!votes) return [];
  const ended = await tx<{ game_id: number }[]>`
    update observations o set ended_at = ${at}, ended_reason = ${`the ${title} ${SOURCES[source].matches.each} is not this game`}
    where o.source = ${source} and o.ended_at is null
      and not exists (
        select from external_ids e
        where e.game_id = o.game_id and e.source = ${source} and e.external_id = o.subject and e.decision = 'verified')
    returning o.game_id`;
  return ended.map((row) => row.game_id);
}

/** Records what a person decided. The rules keep to it from then on. Returns the games whose score is affected. */
export async function decideMatch(tx: Transaction, { source, id, gameId, decision, reason, at }: PersonsDecision): Promise<number[]> {
  if (decision === "verified") {
    if (source === "wikidata") {
      await tx`
        update external_ids set decision = 'rejected', reason = 'A person gave this game another item', decided_by = 'rule', decided_at = ${at}
        where source = 'wikidata' and game_id = ${gameId} and external_id <> ${id}
          and (decision = 'verified' or (decision = 'candidate' and decided_by = 'person'))`;
    }
    // Also what a person decided for a game that is gone, or both would hold the id when it returns.
    await tx`
      update external_ids set decision = 'rejected', reason = ${givenAway(source)}, decided_by = 'rule', decided_at = ${at}
      where source = ${source} and external_id = ${id} and game_id <> ${gameId} and decision <> 'rejected'`;
  }
  await tx`
    insert into external_ids (game_id, source, external_id, url, decision, decided_by, reason, decided_at)
    values (${gameId}, ${source}, ${id}, ${SOURCES[source].matches.page(id)}, ${decision}, 'person', ${reason}, ${at})
    on conflict (game_id, source, external_id) do update set
      decision = excluded.decision, decided_by = excluded.decided_by, reason = excluded.reason, decided_at = excluded.decided_at`;
  return endLostVotes(tx, source, at);
}

/** Everything that persons decided, in that order. While a game is gone from IGDB, their "verified" waits as "candidate". */
export const readDecisions = (sql: Queryable): Promise<(Omit<PersonsDecision, "gameId" | "at"> & { igdb: number; name: string; at: string })[]> => sql`
  select e.source, e.external_id as id, g.igdb_id as igdb, g.name,
    case e.decision when 'candidate' then 'verified' else e.decision end as decision,
    coalesce(e.reason, '') as reason, to_json(e.decided_at)#>>'{}' as at
  from external_ids e join games g on g.id = e.game_id
  where e.decided_by = 'person' and e.source = any(${matchedSources}::text[]) order by e.decided_at, e.id`;

export async function isDecided(sql: Queryable, { source, id, gameId }: Pick<PersonsDecision, "source" | "id" | "gameId">): Promise<boolean> {
  const rows = await sql`
    select from external_ids where source = ${source} and external_id = ${id} and game_id = ${gameId} and decided_by = 'person'`;
  return rows.length > 0;
}

/** The first hundred ids of a source that wait for a person, with those of the most followed games first. */
export const readWaiting = (sql: Queryable, source: MatchedSource): Promise<{ id: string; game: number; name: string; reason: string; all: number }[]> => sql`
  select e.external_id as id, g.id as game, g.name, e.reason, count(*) over ()::int as all
  from external_ids e join games g on g.id = e.game_id
  where e.source = ${source} and e.decision = 'candidate'
  order by g.hypes desc, e.external_id limit 100`;
