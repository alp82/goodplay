import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Database } from "../db/client.ts";

export const scopes = ["list:read", "list:write"];
const fresh = () => randomBytes(32).toString("base64url");
const pkce = (value: string) => createHash("sha256").update(value).digest("base64url");
const same = (left: string, right: string) => timingSafeEqual(Buffer.from(pkce(left)), Buffer.from(pkce(right)));
const once = (params: URLSearchParams) => new Set(params.keys()).size === params.size;
const invalid = (error = "invalid_request") => Response.json({ error }, { status: 400 });

/** Never fetch a client's URLs or use them as HTML. Keep the exact registered spelling. */
function callback(value: string) {
  if (!/^https?:\/\/[^\s\\#@*]+$/.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.username || url.password || url.search || url.href !== value) return false;
  return url.protocol === "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

const registration = z.object({
  client_name: z.string().trim().min(1).max(64).regex(/^[\p{L}\p{N} ._()'+-]+$/u).default("Unnamed app"),
  redirect_uris: z.array(z.string().max(512).refine(callback)).min(1).max(8),
  token_endpoint_auth_method: z.enum(["none", "client_secret_post", "client_secret_basic"]).default("none"),
  grant_types: z.array(z.enum(["authorization_code", "refresh_token"])).default(["authorization_code"]),
  response_types: z.array(z.literal("code")).length(1).default(["code"]),
});

interface Pending {
  client: string;
  name: string;
  redirect: string;
  challenge: string;
  state: string | null;
  scopes: string[];
}

export interface Grant {
  id: string;
  account: string;
  scopes: string[];
  hash: string;
}

/** One resource per issuer. Better Auth handles the browser session. An app never receives it. */
export class AppAccess {
  readonly sql: Database;
  readonly origin: string;
  readonly #secret: string;
  readonly cookie: string;

  constructor(sql: Database, origin: string, secret: string) {
    this.sql = sql;
    this.origin = origin;
    this.#secret = secret;
    this.cookie = origin.startsWith("https:") ? "__Host-goodplay.app" : "goodplay.app";
  }

  #hash = (purpose: string, value: string) => createHmac("sha256", this.#secret).update(JSON.stringify([this.origin, purpose, value])).digest("base64url");

  async register(input: unknown) {
    const data = registration.safeParse(input).data;
    if (!data || !data.grant_types.includes("authorization_code")) return invalid("invalid_client_metadata");
    const id = fresh();
    const secret = data.token_endpoint_auth_method === "none" ? null : fresh();
    await this.sql`insert into account_clients (id, origin, name, redirects, method, secret_hash)
      values (${id},${this.origin},${data.client_name},${data.redirect_uris},${data.token_endpoint_auth_method},${secret && this.#hash("client", secret)})`;
    return Response.json({ ...data, client_id: id, ...(secret && { client_secret: secret }) }, { status: 201 });
  }

  async authorize(params: URLSearchParams) {
    const { client_id, redirect_uri, code_challenge, state, scope, resource, response_type, code_challenge_method } = Object.fromEntries(params);
    if (!once(params) || !client_id || !redirect_uri || !code_challenge || !/^[\w-]{43}$/.test(code_challenge)
      || code_challenge_method !== "S256" || response_type !== "code" || resource !== this.origin + "/mcp"
      || (state && state.length > 1024) || params.has("request_uri") || params.has("request")) return invalid();
    const asked = scope ? scope.split(" ") : scopes;
    if (asked.some((s) => !scopes.includes(s))) return invalid("invalid_scope");
    const cookie = fresh();
    const added = await this.sql`insert into account_requests (cookie_hash,client,redirect,challenge,state,scopes)
      select ${this.#hash("cookie", cookie)},id,${redirect_uri},${code_challenge},${state ?? null},${asked}::text[]
      from account_clients where id=${client_id} and origin=${this.origin} and ${redirect_uri}=any(redirects) and expires_at>now()`;
    if (!added.count) return invalid();
    return new Response(null, { status: 303, headers: {
      location: "/connect",
      "set-cookie": this.cookie + "=" + cookie + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800" + (this.origin.startsWith("https:") ? "; Secure" : ""),
    } });
  }

  #binding(headers: Headers) {
    const cookie = headers.get("cookie")?.split(/;\s*/).find((s) => s.startsWith(this.cookie + "="))?.split("=")[1];
    return this.#hash("cookie", cookie ?? "");
  }

  async pending(headers: Headers, account: string) {
    const binding = this.#binding(headers);
    const [row] = await this.sql<Pending[]>`select r.*,c.name from account_requests r join account_clients c on c.id=r.client
      where cookie_hash=${binding} and c.origin=${this.origin} and r.expires_at>now() and c.expires_at>now()`;
    return row && { name: row.name, destination: new URL(row.redirect).origin, scopes: row.scopes, proof: this.#hash(binding, account) };
  }

  async answer(headers: Headers, account: string, proof: string, selected: string[]) {
    const binding = this.#binding(headers);
    if (!same(proof, this.#hash(binding, account))) return null;
    return this.sql.begin(async (tx) => {
      const [row] = await tx<Pending[]>`delete from account_requests r using account_clients c where c.id=r.client
        and cookie_hash=${binding} and c.origin=${this.origin} and r.expires_at>now() and c.expires_at>now() returning r.*`;
      if (!row || selected.some((s) => !row.scopes.includes(s))) return null;
      const back = new URL(row.redirect);
      if (row.state) back.searchParams.set("state", row.state);
      back.searchParams.set("iss", this.origin);
      if (!selected.length) back.searchParams.set("error", "access_denied");
      else {
        const code = fresh();
        await tx`select from accounts where id=${account} for update`;
        await tx`delete from account_grants where account_id=${account} and client=${row.client}`;
        await tx`insert into account_grants (id,account_id,client,scopes,redirect,challenge,code_hash)
          values (${fresh()},${account},${row.client},${selected},${row.redirect},${row.challenge},${this.#hash("code", code)})`;
        back.searchParams.set("code", code);
      }
      return back.href;
    });
  }

  async exchange(params: URLSearchParams, auth: string | null) {
    if (!once(params) || params.get("resource") !== this.origin + "/mcp") return invalid("invalid_target");
    const { grant_type, code = "", redirect_uri, code_verifier = "", refresh_token = "", client_id, client_secret, scope } = Object.fromEntries(params);
    const client = await this.#identify(auth, client_id, client_secret);
    if (!client) return invalid("invalid_client");
    const refresh = grant_type === "refresh_token";
    const fail = () => invalid("invalid_grant");
    if (refresh) {
      if (!refresh_token || !this.#validRefresh(refresh_token)) return fail();
    } else if (grant_type !== "authorization_code" || !code || !redirect_uri || !code_verifier || !/^[\w.~-]{43,128}$/.test(code_verifier)) return fail();

    return this.sql.begin(async (tx) => {
      const [row] = await tx<(Pending & { id: string; refresh_hash: string })[]>`select * from account_grants where client=${client}
        and expires_at>now() and ${refresh ? tx`id=${refresh_token.split(".")[0]!}` : tx`code_hash=${this.#hash("code", code)}`} for update`;
      if (!row) return fail();
      if (refresh && !same(row.refresh_hash, this.#hash("refresh", refresh_token))) {
        // A previously issued member of this family was used again.
        await tx`delete from account_grants where id=${row.id}`;
        return fail();
      }
      if (!refresh && (row.redirect !== redirect_uri || !same(row.challenge, pkce(code_verifier)))) return fail();
      if (scope && scope.split(" ").some((s) => !row.scopes.includes(s))) return invalid("invalid_scope");
      const access = fresh();
      const family = row.id + "." + fresh();
      const next = family + "." + this.#hash("family", family);
      const seconds = 900;
      await tx`update account_grants set code_hash=null, access_hash=${this.#hash("access", access)}, access_until=now()+${seconds}*interval '1 second',
        refresh_hash=${this.#hash("refresh", next)}, expires_at=now()+interval '7 days' where id=${row.id}`;
      await tx`update account_clients set expires_at=now()+interval '90 days' where id=${client}`;
      return Response.json({ access_token: access, token_type: "Bearer", expires_in: seconds, refresh_token: next, scope: row.scopes.join(" ") });
    });
  }

  async #identify(auth: string | null, client_id?: string, client_secret?: string) {
    const basic = auth?.startsWith("Basic ") ? Buffer.from(auth.slice(6), "base64").toString().split(":") : null;
    const client = basic?.[0] ?? client_id;
    const secret = basic?.[1] ?? client_secret;
    const method = basic ? "client_secret_basic" : secret ? "client_secret_post" : "none";
    if (!client || (auth && (!basic || basic.length !== 2 || client_secret || (client_id && client_id !== client)))) return null;
    const [app] = await this.sql<{ secret_hash: string | null }[]>`select secret_hash from account_clients
      where id=${client} and origin=${this.origin} and method=${method} and expires_at>now()`;
    if (!app || (app.secret_hash && (!secret || !same(app.secret_hash, this.#hash("client", secret))))) return null;

    return client;
  }

  #validRefresh(token: string) {
    const [id, nonce, mac] = token.split(".");
    return token.length === 131 && !!mac && same(mac, this.#hash("family", id + "." + nonce));
  }

  async verify(header: string | null) {
    const token = /^Bearer ([\w-]{43})$/i.exec(header ?? "")?.[1];
    if (!token) return null;
    const [grant] = await this.sql<Grant[]>`select id,account_id as account,scopes,access_hash as hash from account_grants
      where access_hash=${this.#hash("access", token)} and access_until>now() and expires_at>now()`;
    return grant;
  }

  connected(account: string) {
    return this.sql<{ id: string; name: string; scopes: string[]; destination: string }[]>`select g.id,c.name,g.scopes,g.redirect as destination
      from account_grants g join account_clients c on c.id=g.client where g.account_id=${account} and g.expires_at>now() order by c.name`
      .then((rows) => rows.map((row) => ({ ...row, destination: new URL(row.destination).origin })));
  }

  async disconnect(account: string, id: string) {
    await this.sql`delete from account_grants where account_id=${account} and id=${id}`;
  }
}
