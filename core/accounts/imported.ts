import { eligibleSteam } from "../steam/library.ts";
import type { Database, Transaction } from "../db/client.ts";
import { sameImports } from "../taste/imported-apart.ts";
import { combineSteam, type Imported, MOST_IMPORTED, type SteamAnswer, type SteamQuestion, uniteSteam } from "../taste/imported.ts";

/**
 * Takes a change to the imported games, or says why not. The list row is
 * locked. A confirmed change has its own number in the answer. Games that an
 * import wouldn't bring any more are left out, and never stop the others.
 */
export async function exchangeSteam(tx: Transaction, account: string, known: number, request: SteamQuestion, isOn: boolean): Promise<SteamAnswer> {
  const [current] = await tx<[SteamAnswer]>`select steam_revision as revision, steam_games as games from account_lists where account_id = ${account}`;
  if (!request.games) return current;
  const written = { ...(request.write && { written: request.write }) };
  const save = async (games: Imported[]) => {
    await tx`update account_lists set steam_games = ${tx.json(games)}, steam_revision = steam_revision + 1 where account_id = ${account}`;
    return { revision: known + 1, games, ...written };
  };
  // Nobody can tell a removal from another one, so a late one has to be content with the list as it is.
  if (!request.games.length) return request.revision === known ? save([]) : current;
  if (!isOn) return { ...current, problem: "off" };
  const all = request.merge ? uniteSteam(current.games, request.games) : request.games;
  const eligible = await eligibleSteam(tx, all.map(([id]) => id));
  const games = all.filter(([id]) => eligible.has(id));
  // The answer to the first try was lost, or there is nothing new.
  if (sameImports(current.games, games)) return { ...current, ...written };
  // A single change since then that left games there was no removal. With more of them nobody knows.
  const isInTime = request.revision === known || (request.merge && request.revision === known - 1 && current.games.length > 0);
  if (!isInTime) return { ...current, problem: "changed" };
  if (games.length > MOST_IMPORTED) return { ...current, problem: "full" };
  return { ...(await save(games)), ...(request.merge && { previous: current.games }) };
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
