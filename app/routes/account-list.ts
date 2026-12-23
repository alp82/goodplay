import { readListQuestion, syncList } from "../../core/accounts/list.ts";
import { Turns } from "../../core/accounts/turns.ts";
import { accountsFor, callerOf, isFromHere, own, report } from "../account/accounts.server";
import { sql } from "../database.server";
import type { Route } from "./+types/account-list";

/** As many words as go in one question are smaller than this. */
const MOST_BYTES = 200_000;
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
    const question = readListQuestion(await readBody(request));
    if (!question) return refuse(400, headers);
    // Somebody else signed in here since. What is waiting isn't theirs.
    if (question.account !== null && question.account !== somebody.id) return refuse(409, headers);
    const answer = await turns.take(somebody.id, () => syncList(sql, somebody.id, question));
    return answer ? Response.json(answer, { headers: own(headers) }) : refuse(429, headers);
  } catch (error) {
    report("Keeping a list", error);
    return refuse(500);
  }
}

export const loader = () => refuse(405);

const refuse = (status: number, headers?: Headers) => new Response(null, { status, headers: own(headers) });

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > MOST_BYTES) return null;
  const text = await request.text();
  try {
    return text.length > MOST_BYTES ? null : JSON.parse(text);
  } catch {
    return null;
  }
}
