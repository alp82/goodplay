import { SteamOverflow } from "../../core/taste/imported.ts";
import { redirect } from "react-router";
import { OUTSIDE_WAYS } from "../../core/accounts/ways.ts";
import { logFailure } from "../../core/log.ts";
import { accountsFor, callerOf, own } from "../account/accounts.server";
import type { Route } from "./+types/way-back";

/** Somebody comes back from Google, Steam or Discord. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const [accounts, way] = [accountsFor(request), OUTSIDE_WAYS.find((one) => one === params.way)];
  if (!accounts || !way) return new Response(null, { status: 404 });
  try {
    const { to, problem, headers } = await accounts.comeBack(way, new URL(request.url).searchParams, callerOf(request));
    return redirect(problem ? `${to}${to.includes("?") ? "&" : "?"}${new URLSearchParams({ problem, way })}` : to, { headers: own(headers) });
  } catch (error) {
    if (error instanceof SteamOverflow) return redirect("/account?problem=full", { headers: own() });
    logFailure(`Coming back from ${way}`, error);
    return redirect(`/sign-in?${new URLSearchParams({ problem: "failed", way })}`, { headers: own() });
  }
}
