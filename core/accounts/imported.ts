import { eligibleSteam } from "../steam/library.ts";
import type { Database, Transaction } from "../db/client.ts";
import { combineSteam, type Imported, type SteamAnswer, type SteamQuestion, SteamOverflow } from "../taste/imported.ts";

export class UnknownSteamGame extends Error {}

/** Only a committed change echoes its operation number. The list row is locked.
 * A guest may cross one intervening refresh: if it were a removal the row
 * would be empty. Across more changes we cannot rule out a removal in between. */
export async function exchangeSteam(tx: Transaction, account: string, known: number, request: SteamQuestion): Promise<SteamAnswer> {
  const [current] = await tx<[SteamAnswer]>`select steam_revision as revision, steam_games as games from account_lists where account_id = ${account}`;
  if (!request.games) return current;
  if (request.revision !== known) {
    if (!request.merge || !current.games.length) return current;
    if (known !== request.revision + 1) return { ...current, problem: "changed" };
  }
  let games = request.games;
  if (request.merge) {
    try {
      games = combineSteam(current.games, games);
    } catch (error) {
      if (error instanceof SteamOverflow) return { ...current, problem: "full" };
      throw error;
    }
  }
  if (games.length && !(await eligibleSteam(tx, games.map(([id]) => id)))) throw new UnknownSteamGame();
  await tx`update account_lists set steam_games = ${tx.json(games)}, steam_revision = steam_revision + 1 where account_id = ${account}`;
  return { revision: known + 1, games, ...(request.write && { written: request.write }), ...(request.merge && { previous: current.games }) };
}

export async function joinSteam(tx: Transaction, into: string, from: string) {
  const rows = await tx<{ account: string; games: Imported[] }[]>`select account_id as account, steam_games as games from account_lists where account_id in (${into}, ${from})`;
  const gamesOf = (id: string) => rows.find((row) => row.account === id)?.games ?? [];
  const games = combineSteam(gamesOf(into), gamesOf(from));
  await tx`update account_lists set steam_games = ${tx.json(games)}, steam_revision = steam_revision + 1 where account_id = ${into}`;
}

/** Bump even an empty list to retire any import still on its way. */
export async function disconnectSteam(tx: Transaction, account: string) {
  await tx`insert into account_lists (account_id, steam_revision) values (${account}, 1)
    on conflict (account_id) do update set steam_games = '[]', steam_revision = account_lists.steam_revision + 1`;
}

export async function connectedNumber(sql: Database, token: string) {
  const [row] = await sql<{ their_id: string }[]>`
    select w.their_id from account_sessions s join account_ways w on w.account_id = s.account_id
    where s.token = ${token} and s.expires_at > now() and w.way = 'steam'`;
  return row?.their_id ?? null;
}
