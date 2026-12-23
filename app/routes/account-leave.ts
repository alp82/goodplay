import { accountsFor, callerOf, isFromHere, own, report } from "../account/accounts.server";
import type { Route } from "./+types/account-leave";

/** Signs somebody out, or deletes their account. The browser clears its own copy when this has worked. */
export async function action({ request }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) return refuse(403);
  try {
    const caller = callerOf(request);
    const wish = ((await request.json().catch(() => null)) as { do?: unknown } | null)?.do;
    if (wish === "out") return new Response(null, { status: 204, headers: own((await accounts.signOut(caller)).headers) });
    if (wish !== "delete") return refuse(400);
    const { somebody, headers } = await accounts.who(caller);
    // Somebody whose account is gone already has what they wanted.
    return new Response(null, { status: 204, headers: own(somebody ? (await accounts.remove(somebody, caller)).headers : headers) });
  } catch (error) {
    report("Leaving", error);
    return refuse(500);
  }
}

export const loader = () => refuse(405);

const refuse = (status: number) => new Response(null, { status, headers: own() });
