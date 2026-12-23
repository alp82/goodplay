import type { Transaction } from "../db/client.ts";
import { SOURCES } from "../sources.ts";
import { type Decision, settleSteamClaims, type SteamClaim } from "./steam.ts";

/** Decides on every Steam id again, and ends the observations of ids we no longer rely on. */
export async function rebuildSteamMatches(tx: Transaction, at: Date): Promise<void> {
  // A game that is gone from IGDB must not keep an app from the game it was merged into.
  // A person's decision stays theirs, and holds again when the game returns.
  await tx`
    update external_ids e
    set decision = 'candidate', reason = 'The game is gone from IGDB', decided_at = ${at}
    from games g
    where g.id = e.game_id and g.removed_at is not null and e.source = 'steam' and e.decision = 'verified'`;
  const rows = await tx<(SteamClaim & { decision: string; reason: string | null })[]>`
    select e.id, e.game_id as "gameId", coalesce(f.main_game_id, e.game_id) as "mainGameId",
      e.external_id as "appId", e.url, type.name as "platformType",
      coalesce(w.urls, '{}') as websites,
      case when e.decided_by = 'person' then
        case e.decision when 'candidate' then 'verified' else e.decision end
      end as "decidedByPerson",
      e.decision, e.reason
    from external_ids e
    join games g on g.id = e.game_id and g.removed_at is null
    left join foldings f on f.game_id = e.game_id
    left join terms platform on platform.kind = 'platform' and platform.id = e.platform_id
    left join terms type on type.kind = 'platform-type' and type.id = (platform.details->>'platform_type')::int
    left join lateral (
      select array_agg(url) as urls from websites where game_id = e.game_id and url ilike '%steam%'
    ) w on true
    where e.source = 'steam'`;

  const changes: { id: number; decision: Decision; reason: string; by: "person" | "rule" }[] = [];
  for (const claims of Map.groupBy(rows, (row) => row.appId).values()) {
    const settled = settleSteamClaims(claims);
    for (const claim of claims) {
      if (claim.decidedByPerson) {
        if (claim.decision !== claim.decidedByPerson) {
          changes.push({ id: claim.id, decision: claim.decidedByPerson, reason: "The game is back on IGDB", by: "person" });
        }
        continue;
      }
      const judgement = settled.get(claim.id)!;
      if (judgement.decision !== claim.decision || judgement.reason !== claim.reason) {
        changes.push({ id: claim.id, ...judgement, by: "rule" });
      }
    }
  }
  if (changes.length > 0) {
    // First everything that stops being verified: an app can be verified for one game at a time.
    for (const verified of [false, true]) {
      const batch = changes.filter((change) => (change.decision === "verified") === verified);
      await tx`
        update external_ids e
        set decision = c.decision, reason = c.reason, decided_by = c.by, decided_at = ${at}
        from jsonb_to_recordset(${tx.json(batch)}) as c(id int, decision text, reason text, by text)
        where e.id = c.id`;
    }
  }
  await endUnmatchedObservations(tx, at);
}

/** Steam totals only count for the game its app is verified for. */
async function endUnmatchedObservations(tx: Transaction, at: Date): Promise<number[]> {
  const ended = await tx<{ game_id: number }[]>`
    update observations o set ended_at = ${at}, ended_reason = 'the Steam app is not this game'
    where o.source = 'steam' and o.ended_at is null
      and not exists (
        select from external_ids e
        where e.game_id = o.game_id and e.source = 'steam' and e.external_id = o.subject and e.decision = 'verified')
    returning o.game_id`;
  return ended.map((row) => row.game_id);
}

/**
 * Records a person's decision about a Steam app and a game. The rules keep to
 * it from then on. Returns the games whose score is affected.
 */
export async function decideSteamMatch(
  tx: Transaction,
  options: { appId: string; gameId: number; decision: "verified" | "rejected"; reason: string; at: Date },
): Promise<number[]> {
  const { appId, gameId, decision, reason, at } = options;
  if (decision === "verified") {
    await tx`
      update external_ids set decision = 'rejected', reason = 'A person gave this app to another game',
        decided_by = 'rule', decided_at = ${at}
      where source = 'steam' and external_id = ${appId} and game_id <> ${gameId} and decision <> 'rejected'`;
  }
  await tx`
    insert into external_ids (game_id, source, external_id, url, decision, decided_by, reason, decided_at)
    values (${gameId}, 'steam', ${appId}, ${SOURCES.steam.matches.page(appId)},
      ${decision}, 'person', ${reason}, ${at})
    on conflict (game_id, source, external_id) do update set
      decision = excluded.decision, decided_by = excluded.decided_by,
      reason = excluded.reason, decided_at = excluded.decided_at`;
  // The app may have been checked for another game before, so it is asked about again.
  await tx`delete from steam_checks where app_id = ${appId}`;
  return endUnmatchedObservations(tx, at);
}
