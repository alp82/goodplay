import { accountsFor, callerOf, isFromHere, own } from "../account/accounts.server";
import { logFailure } from "../../core/log.ts";
import { JSON_BYTES } from "../body.ts";
import { readJson } from "../read-json.server.ts";
import type { Route } from "./+types/account-leave";

/** What somebody wants and whose account it is take far less. */
const MOST_BYTES = JSON_BYTES["account/leave"];

/** Signs somebody out, or deletes their account. The browser clears its own copy when this has worked. */
export async function action({ request }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) return refuse(403);
  try {
    const caller = callerOf(request);
    const { do: wish, account } = ((await readJson(request, MOST_BYTES)) ?? {}) as { do?: unknown; account?: unknown };
    if (wish === "out") return new Response(null, { status: 204, headers: own((await accounts.signOut(caller)).headers) });
    if (wish !== "delete") return refuse(400);
    const { somebody } = await accounts.who(caller);
    if (!somebody) return refuse(401);
    // In another tab they may have signed in to another account since. That isn't the one they want to be rid of.
    if (account !== somebody.id) return refuse(409);
    return new Response(null, { status: 204, headers: own((await accounts.remove(somebody, caller)).headers) });
  } catch (error) {
    logFailure("Leaving", error);
    return refuse(500);
  }
}

export const loader = () => refuse(405);

const refuse = (status: number) => new Response(null, { status, headers: own() });
