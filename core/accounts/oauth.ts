import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Limits } from "./limits.ts";
import type { Database } from "../db/client.ts";

export const scopes = ["list:read", "list:write"];
const fresh = () => randomBytes(32).toString("base64url");
const pkce = (value: string) => createHash("sha256").update(value).digest("base64url");
const same = (left: string, right: string) => timingSafeEqual(Buffer.from(pkce(left)), Buffer.from(pkce(right)));
const clientId = (value: string | undefined): value is string => !!value && /^[\w-]{43}$/.test(value);
const once = (params: URLSearchParams) => new Set(params.keys()).size === params.size;
const invalid = (error = "invalid_request") => Response.json({ error }, { status: 400 });

// Only this specific native callback is supported. A custom scheme has no web origin.
const desktop = "cursor://anysphere.cursor-mcp/oauth/callback";
const destination = (uri: string) => uri === desktop ? desktop : new URL(uri).origin;
const loopback = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

/** Never fetch a client's URLs or use them as HTML. Keep the exact registered spelling. */
function callback(value: string) {
  if (value === desktop) return true;
  if (!/^https?:\/\/[^\s\\#@*]+$/.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.username || url.password || url.search || url.port === "0") return false;
  if (!loopback(url)) return url.protocol === "https:" && url.href === value;
  // URL adds the root slash and omits the default port. Accept those spellings only.
  const path = url.pathname === "/" && !value.endsWith("/") ? "" : url.pathname;
  const port = url.protocol === "http:" ? 80 : 443;
  return value === url.origin + path || (!url.port && value === `${url.origin}:${port}${path}`);
}

/** At authorization only, a native client may have found a different free port. */
function matches(registered: string, requested: string) {
  if (registered === requested) return true;
  const url = new URL(requested);
  if (!loopback(url)) return false;
  const known = new URL(registered);
  known.port = url.port;
  return known.href === url.href;
}

const registration = z.object({
  client_name: z.string().trim().min(1).max(64).regex(/^[\p{L}\p{N} .:_()'+-]+$/u).default("Unnamed app"),
  redirect_uris: z.array(z.string().max(512).refine(callback)).min(1).max(8),
  token_endpoint_auth_method: z.enum(["none", "client_secret_post", "client_secret_basic"]).default("none"),
  grant_types: z.array(z.string()).default(["authorization_code"])
    .transform((types) => types.filter((type) => type === "authorization_code" || type === "refresh_token")),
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

interface Permission extends Pick<Pending, "redirect" | "challenge" | "scopes"> {
  id: string;
  family: string;
  access_hash: string | null;
  refresh_hash: string | null;
  previous_hash: string | null;
  retry_salt: string | null;
  recent: boolean;
  timely: boolean;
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
    if (!once(params) || !clientId(client_id) || !redirect_uri || !code_challenge || !/^[\w-]{43}$/.test(code_challenge)
      || code_challenge_method !== "S256" || response_type !== "code" || resource !== this.origin + "/mcp"
      || (state && state.length > 1024) || params.has("request_uri") || params.has("request")) return invalid();
    const asked = scope ? scope.split(" ") : scopes;
    if (asked.some((s) => !scopes.includes(s))) return invalid("invalid_scope");
    if (!await this.#registered(client_id, redirect_uri)) return invalid();
    const cookie = fresh();
    // Leave time for the whole consent and code exchange even in the last minute of registration.
    const added = await this.sql`with registered as (
      update account_clients set expires_at=greatest(expires_at, now()+interval '32 minutes')
      where id=${client_id} and origin=${this.origin} and expires_at>now() returning id
    ) insert into account_requests (cookie_hash,client,redirect,challenge,state,scopes)
      select ${this.#hash("cookie", cookie)},id,${redirect_uri},${code_challenge},${state ?? null},${asked}::text[]
      from registered`;
    if (!added.count) return invalid();
    return new Response(null, { status: 303, headers: {
      location: "/connect",
      "set-cookie": this.cookie + "=" + cookie + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800" + (this.origin.startsWith("https:") ? "; Secure" : ""),
    } });
  }

  async #registered(client_id: string, redirect_uri: string) {
    if (redirect_uri.length > 512 || !callback(redirect_uri)) return false;
    const [app] = await this.sql<{ redirects: string[] }[]>`select redirects from account_clients
      where id=${client_id} and origin=${this.origin} and expires_at>now()`;
    return app?.redirects.some((uri) => matches(uri, redirect_uri)) ?? false;
  }

  #binding(headers: Headers) {
    const cookie = headers.get("cookie")?.split(/;\s*/).find((s) => s.startsWith(this.cookie + "="))?.split("=")[1];
    return this.#hash("cookie", cookie ?? "");
  }

  async pending(headers: Headers, account: string) {
    const binding = this.#binding(headers);
    const [row] = await this.sql<Pending[]>`select r.*,c.name from account_requests r join account_clients c on c.id=r.client
      where cookie_hash=${binding} and c.origin=${this.origin} and r.expires_at>now() and c.expires_at>now()`;
    return row && { name: row.name, destination: destination(row.redirect), scopes: row.scopes, proof: this.#hash(binding, account) };
  }

  async answer(headers: Headers, account: string, session: string, proof: string, selected: string[]) {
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
        if (!(await tx`select from account_sessions where id=${session} and account_id=${account} and expires_at>clock_timestamp() for share`).count) return null;
        // A permission belongs to this account and client. Keep its receipts, replace all credentials.
        await tx`insert into account_grants (id,account_id,client,scopes,redirect,challenge,code_hash,family)
          values (${fresh()},${account},${row.client},${selected},${row.redirect},${row.challenge},${this.#hash("code", code)},${fresh()})
          on conflict (account_id,client) do update set scopes=excluded.scopes, redirect=excluded.redirect,
            challenge=excluded.challenge, code_hash=excluded.code_hash, code_until=excluded.code_until, family=excluded.family,
            access_hash=null, access_until=null, refresh_hash=null, previous_hash=null, retry_until=null, retry_salt=null,
            expires_at=greatest(account_grants.expires_at, excluded.expires_at)`;
        back.searchParams.set("code", code);
      }
      return back.href;
    });
  }

  async exchange(params: URLSearchParams, auth: string | null, limits: Limits) {
    const { grant_type, code = "", redirect_uri, code_verifier = "", refresh_token = "", client_id, client_secret, scope } = Object.fromEntries(params);
    const refresh = grant_type === "refresh_token";
    const target = params.get("resource") ?? (refresh ? this.origin + "/mcp" : null);
    if (!once(params) || target !== this.origin + "/mcp") return invalid("invalid_target");
    const client = await this.#identify(auth, client_id, client_secret);
    if (!client) return invalid("invalid_client");
    const fail = () => invalid("invalid_grant");
    if (refresh) {
      if (!refresh_token || !this.#validRefresh(refresh_token)) return fail();
    } else if (grant_type !== "authorization_code" || !code || !redirect_uri || !code_verifier || !/^[\w.~-]{43,128}$/.test(code_verifier)) return fail();

    return this.sql.begin(async (tx) => {
      const [row] = await tx<Permission[]>`select *,retry_until>clock_timestamp() as recent,code_until>clock_timestamp() as timely
        from account_grants where client=${client} and expires_at>now()
        and ${refresh ? tx`family=${refresh_token.split(".")[0]!}` : tx`code_hash=${this.#hash("code", code)}`} for update`;
      if (!row) return fail();
      if (!refresh && (row.redirect !== redirect_uri || !same(row.challenge, pkce(code_verifier)))) return fail();
      const use = refresh ? this.#renewal(row, refresh_token) : row.access_hash ? "reused" : "new";
      if (use === "reused") {
        await tx`delete from account_grants where id=${row.id}`;
        return fail();
      }
      if (!refresh && !row.timely) return fail();
      if (scope && scope.split(" ").some((s) => !row.scopes.includes(s))) return invalid("invalid_scope");
      if (refresh && await limits.take("renewals for", row.id, 1, tx)) return new Response(null, { status: 429 });
      const salt = use === "retry" ? row.retry_salt : fresh();
      if (!salt) return fail();
      const tokens = this.#tokens(row, salt + refresh_token);
      if (use !== "retry") {
        await tx`update account_grants set access_hash=${this.#hash("access", tokens.access_token)},
          access_until=now()+${tokens.expires_in}*interval '1 second', previous_hash=refresh_hash,
          retry_until=case when refresh_hash is not null then now()+interval '30 seconds' end, retry_salt=${refresh ? salt : null},
          refresh_hash=${this.#hash("refresh", tokens.refresh_token)}, expires_at=now()+interval '7 days' where id=${row.id}`;
        await tx`update account_clients set expires_at=now()+interval '90 days' where id=${client}`;
      }
      return Response.json(tokens);
    });
  }

  #renewal(row: Permission, token: string) {
    const hash = this.#hash("refresh", token);
    if (row.refresh_hash && same(row.refresh_hash, hash)) return "new";
    return row.recent && row.previous_hash && same(row.previous_hash, hash) ? "retry" : "reused";
  }

  /** Each renewal adds fresh randomness. Repeating the answer requires both the previous token and the temporary salt. */
  #tokens(row: Permission, seed: string) {
    const access = this.#hash("new access", seed);
    const family = row.family + "." + this.#hash("new refresh", seed);
    const next = family + "." + this.#hash("family", family);
    const seconds = 900;
    return { access_token: access, token_type: "Bearer", expires_in: seconds, refresh_token: next, scope: row.scopes.join(" ") };
  }

  async #identify(auth: string | null, client_id?: string, client_secret?: string) {
    const basic = auth?.startsWith("Basic ") ? Buffer.from(auth.slice(6), "base64").toString().split(":") : null;
    const client = basic?.[0] ?? client_id;
    const secret = basic?.[1] ?? client_secret;
    const method = basic ? "client_secret_basic" : secret ? "client_secret_post" : "none";
    if (!clientId(client) || (auth && (!basic || basic.length !== 2 || client_secret || (client_id && client_id !== client)))) return null;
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
    const [grant] = await this.sql<(Grant & { pending: boolean })[]>`select id,account_id as account,scopes,access_hash as hash,
      previous_hash is not null as pending from account_grants
      where access_hash=${this.#hash("access", token)} and access_until>now() and expires_at>now()`;
    if (!grant?.pending) return grant;
    // Serialize the first use with rotation and revocation. A later token has its own retry window.
    const closed = await this.sql`update account_grants set previous_hash=null, retry_until=null, retry_salt=null
      where id=${grant.id} and access_hash=${grant.hash} and access_until>now() and expires_at>now()`;
    return closed.count ? grant : null;
  }

  connected(account: string) {
    return this.sql<{ id: string; name: string; scopes: string[]; destination: string }[]>`select g.id,c.name,g.scopes,g.redirect as destination
      from account_grants g join account_clients c on c.id=g.client where g.account_id=${account} and g.expires_at>now() order by c.name`
      .then((rows) => rows.map((row) => ({ ...row, destination: destination(row.destination) })));
  }

  async disconnect(account: string, id: string) {
    await this.sql`delete from account_grants where account_id=${account} and id=${id}`;
  }
}
