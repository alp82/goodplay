import { homeAddress } from "../../core/config.ts";
import { accountsFor, callerOf, hasSession, isFromHere, own } from "../account/accounts.server.ts";
import { withBody } from "../body.ts";
import { sameCatalog } from "../database.server";
import { bringSteam, canAsk, canBringSteam, finishSteam, returnFromSteam, visitSteam } from "../taste/steam.server.ts";
import type { Route } from "./+types/steam-games";
import { ROOT } from "../../core/language.ts";

/** Only Valve supplies the OpenID query. Never render it, propagate it or send it as a referrer. */
export async function loader({ request }: Route.LoaderArgs) {
  const headers = own();
  headers.set("referrer-policy", "no-referrer");
  let result = "cancelled";
  try {
    const origin = accountsFor(request)?.origin ?? homeAddress();
    if (request.method === "GET" && origin) result = await returnFromSteam(request, origin, headers) ?? result;
  } catch {
    result = "offline";
  }
  headers.set("location", `${ROOT}/for-you?steam=` + result);
  return new Response(null, { status: 303, headers });
}

export async function action({ request: incoming }: Route.ActionArgs) {
  const request = withBody(incoming);
  const headers = own();
  const reply = (value: unknown) => Response.json(value, { headers: own(headers) });
  try {
    const accounts = accountsFor(request);
    const origin = accounts?.origin ?? homeAddress();
    if (request.method !== "POST" || !origin || !isFromHere(request, { origin }) || !canBringSteam()) return new Response(null, { status: 403, headers });
    if (!(await sameCatalog(request))) return new Response(null, { status: 412, headers });
    const network = callerOf(request).network;
    const step = request.headers.get("x-goodplay-steam");
    if (!step) return new Response(null, { status: 400, headers });
    if (step !== "start") {
      const id = await finishSteam(request, origin, headers, step);
      return reply(id ? await bringSteam(id, network) : { status: "cancelled" });
    }
    if (!canAsk(network)) return reply({ status: "busy" });
    const connected = accounts && hasSession(request) && await accounts.connectedSteam(request.headers);
    return reply(connected ? await bringSteam(connected, network) : await visitSteam(origin, headers));
  } catch {
    return reply({ status: "offline" });
  }
}
