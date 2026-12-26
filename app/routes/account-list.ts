import { readListQuestion, syncList, Turns, UnknownSteamGame } from "../../core/accounts/index.ts";
import { logFailure } from "../../core/log.ts";
import { accountsFor, callerOf, isFromHere, own } from "../account/accounts.server";
import { sameCatalog, sql } from "../database.server";
import { canBringSteam } from "../taste/steam.server.ts";
import { listBytes } from "../body.ts";
import { readJson } from "../read-json.server.ts";
import type { Route } from "./+types/account-list";

/** Lists get by with a quarter of the connections to the database. The others are for the pages, however many lists come at once. */
const turns = new Turns(Math.max(1, Math.floor(sql.options.max / 4)));

/**
 * Keeps somebody's list the same on all their devices. It goes both ways in
 * the body of a request, and whose list it is follows from the cookie alone.
 */
export async function action({ request }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (request.method !== "POST") return refuse(405);
  if (!accounts || !isFromHere(request, accounts)) return refuse(403);
  try {
    const { somebody, headers } = await accounts.who(callerOf(request), { renew: true });
    if (!somebody) return refuse(401, headers);
    if (await accounts.takeList(somebody.id)) return refuse(429, headers);
    const question = readListQuestion(await readJson(request, listBytes(request.headers)));
    if (!question) return refuse(400, headers);
    if (question.steam?.games?.length && !canBringSteam()) return refuse(403, headers);
    if (!(await sameCatalog(request))) return refuse(412);
    // Somebody else signed in here since. What is waiting isn't theirs.
    if (question.account !== null && question.account !== somebody.id) return refuse(409, headers);
    const answer = await turns.take(somebody.id, () => syncList(sql, somebody.id, question));
    return answer ? Response.json(answer, { headers: own(headers) }) : refuse(429, headers);
  } catch (error) {
    if (error instanceof UnknownSteamGame) return refuse(400);
    logFailure("Keeping a list", error);
    return refuse(500);
  }
}

export const loader = () => refuse(405);

const refuse = (status: number, headers?: Headers) => new Response(null, { status, headers: own(headers) });
