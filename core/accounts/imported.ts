import { eligibleSteam } from "../steam/library.ts";
import type { Database, Transaction } from "../db/client.ts";
import { combineSteam, type Imported, MOST_IMPORTED, type SteamAnswer, type SteamQuestion, uniteSteam } from "../taste/imported.ts";

/**
 * Takes a change to the imported games, or says why not. The list row is
 * locked. A confirmed change has its own number in the answer. Games that an
 * import wouldn't bring any more are left out, and never stop the others.
 */
export async function exchangeSteam(tx: Transaction, account: string, known: number, request: SteamQuestion, isOn: boolean): Promise<SteamAnswer> {
  const [current] = await tx<[SteamAnswer]>`select steam_revision as revision, steam_games as games from account_lists where account_id = ${account}`;
  if (!request.games) return current;
  const save = async (games: Imported[]) => {
    await tx`update account_lists set steam_games = ${tx.json(games)}, steam_revision = steam_revision + 1 where account_id = ${account}`;
    return { revision: known + 1, games };
  };
  // Check under the row lock, even if a newer removal left the very same empty list.
  if (request.revision !== known) return { ...current, problem: "changed" };
  if (!request.games.length) return save([]);
  if (!isOn) return { ...current, problem: "off" };
  const all = request.merge ? uniteSteam(current.games, request.games) : request.games;
  const eligible = await eligibleSteam(tx, all.map(([id]) => id));
  const games = all.filter(([id]) => eligible.has(id));
  if (games.length > MOST_IMPORTED) return { ...current, problem: "full" };
  return save(games);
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
