import { homeAddress } from "../../core/config.ts";
import { accountsFor, callerOf, hasSession, isFromHere, own } from "../account/accounts.server.ts";
import { bringSteam, canAsk, canBringSteam, finishSteam, returnFromSteam, visitSteam } from "../taste/steam.server.ts";
import type { Route } from "./+types/steam-games";

/** Only Valve supplies the OpenID query. Never render it, propagate it or send it as a referrer. */
export async function loader({ request }: Route.LoaderArgs) {
  const headers = own();
  headers.set("referrer-policy", "no-referrer");
  let result = "cancelled";
  try {
    const origin = accountsFor(request)?.origin ?? homeAddress();
    if (request.method === "GET" && origin && await returnFromSteam(request, origin, headers)) result = "return";
  } catch {
    result = "offline";
  }
  headers.set("location", "/for-you?steam=" + result);
  return new Response(null, { status: 303, headers });
}

export async function action({ request }: Route.ActionArgs) {
  const headers = own();
  const reply = (value: unknown) => Response.json(value, { headers: own(headers) });
  try {
    const accounts = accountsFor(request);
    const origin = accounts?.origin ?? homeAddress();
    if (request.method !== "POST" || !origin || !isFromHere(request, { origin }) || !canBringSteam()) return new Response(null, { status: 403, headers });
    if (request.headers.get("x-goodplay-steam") === "return") {
      const id = finishSteam(request, origin, headers);
      return reply(id ? await bringSteam(id) : { status: "cancelled" });
    }
    if (request.headers.get("x-goodplay-steam") !== "start") return new Response(null, { status: 400, headers });
    if (!canAsk(callerOf(request).network)) return reply({ status: "busy" });
    const connected = accounts && hasSession(request) && await accounts.connectedSteam(request.headers);
    return reply(connected ? await bringSteam(connected) : visitSteam(origin, headers));
  } catch {
    return reply({ status: "offline" });
  }
}
