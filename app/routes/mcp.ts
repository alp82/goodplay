import { scopes } from "../../core/accounts/index.ts";
import { accountsFor, callerOf, isFromHere } from "../account/accounts.server";
import { serveTools } from "../account/tools.server";
import { JSON_BYTES, withBody } from "../body.ts";
import { readBody, readJson } from "../read-json.server.ts";

const refuse = (status: number) => new Response(null, { status });

async function handle(request: Request) {
  const accounts = accountsFor(request);
  if (!accounts) return refuse(404);
  const { apps, origin, limits } = accounts;
  const url = new URL(request.url);
  const caller = callerOf(request);
  const { network } = caller;
  if (url.pathname === "/mcp") return url.search ? refuse(400) : serveTools(request, accounts, network);
  if (request.method === "GET") {
    if (url.pathname === "/.well-known/oauth-authorization-server") return Response.json({
      issuer: origin, authorization_endpoint: origin + "/oauth/authorize", registration_endpoint: origin + "/oauth/register",
      token_endpoint: origin + "/oauth/token", scopes_supported: scopes, response_types_supported: ["code"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_basic", "client_secret_post"],
      grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
      authorization_response_iss_parameter_supported: true,
    });
    if (url.pathname.startsWith("/.well-known/oauth-protected-resource")) return Response.json({
      resource: origin + "/mcp", authorization_servers: [origin], scopes_supported: scopes, bearer_methods_supported: ["header"],
    });
    if (url.pathname !== "/oauth/authorize") return refuse(405);
    if (await limits.take("oauth from", network)) return refuse(429);
    return apps.authorize(url.searchParams);
  }
  return post(request, url, accounts);
}

async function post(request: Request, url: URL, accounts: NonNullable<ReturnType<typeof accountsFor>>) {
  const { apps, limits } = accounts;
  const caller = callerOf(request);
  const { network } = caller;
  if (request.method !== "POST" || url.search) return refuse(405);
  const type = request.headers.get("content-type")?.split(";")[0];
  if (url.pathname === "/oauth/register" && type === "application/json") {
    if (await limits.takeAll(["apps from", network], ["apps of all", "all"])) return refuse(429);
    return apps.register(await readJson(request, JSON_BYTES["oauth/register"]));
  }
  if (url.pathname === "/oauth/token") {
    const response = type === "application/x-www-form-urlencoded" ? await exchange(request, accounts).catch(() => refuse(400)) : refuse(400);
    if (response.status === 400 && await limits.take("calls from", network)) return refuse(429);
    return response;
  }
  if (await limits.take("oauth from", network)) return refuse(429);
  if (url.pathname !== "/oauth/answer" || !isFromHere(request, accounts)) return refuse(403);
  const { somebody, session } = await accounts.who(caller);
  if (!somebody || !session) return refuse(401);
  const form = await withBody(request).formData();
  const selected = form.get("allow") === "yes" ? form.getAll("scope").map(String) : [];
  if (selected.length && await limits.take("apps for", somebody.id)) return refuse(429);
  const back = await apps.answer(request.headers, somebody.id, session, String(form.get("proof")), selected);
  return back ? Response.json({ back }) : refuse(400);
}

async function exchange(request: Request, { apps, limits }: NonNullable<ReturnType<typeof accountsFor>>) {
  const params = new URLSearchParams(await readBody(request, JSON_BYTES["oauth/token"]) ?? "");
  return apps.exchange(params, request.headers.get("authorization"), limits);
}

export async function loader({ request }: { request: Request }) {
  const response = await handle(request).catch(() => refuse(400));
  response.headers.set("cache-control", "no-store");
  response.headers.set("referrer-policy", "no-referrer");
  return response;
}

export const headers = () => ({ "cache-control": "no-store" });
export const action = loader;
