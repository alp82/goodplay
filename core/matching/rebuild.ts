import type { Transaction } from "../db/client.ts";
import { decideMatch, type Judge, type PersonsDecision } from "./matches.ts";
import { settleSteamClaims, type SteamClaim } from "./steam.ts";

/** Judges IGDB's word on every Steam app, by the links that came with it. */
export const judgeSteamApps: Judge = async (tx) => {
  const claims = await tx<SteamClaim[]>`
    select e.id, e.game_id as "gameId", coalesce(f.main_game_id, e.game_id) as "mainGameId",
      e.external_id as "appId", e.url, type.name as "platformType",
      coalesce(w.urls, '{}') as websites, case when e.decided_by = 'person' then e.decision end as "decidedByPerson"
    from external_ids e
    join games g on g.id = e.game_id and g.removed_at is null
    left join foldings f on f.game_id = e.game_id
    left join terms platform on platform.kind = 'platform' and platform.id = e.platform_id
    left join terms type on type.kind = 'platform-type' and type.id = (platform.details->>'platform_type')::int
    left join lateral (
      select array_agg(url) as urls from websites where game_id = e.game_id and url ilike '%steam%'
    ) w on true
    where e.source = 'steam'`;
  return [...Map.groupBy(claims, ({ appId }) => appId).values()].flatMap((own) => {
    const settled = settleSteamClaims(own);
    return own.map(({ id, appId, gameId }) => ({ id: appId, gameId, ...settled.get(id)! }));
  });
};

/** `decideMatch` for a Steam app. */
export const decideSteamMatch = (tx: Transaction, { appId, ...decided }: Omit<PersonsDecision, "source" | "id"> & { appId: string }): Promise<number[]> =>
  decideMatch(tx, { source: "steam", id: appId, ...decided });
