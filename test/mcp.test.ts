import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { request as sendHttp } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { beforeAll, expect, test, vi } from "vitest";
import { fromSteam } from "../app/taste/imported.ts";
import { EMPTY_FORM } from "../core/taste/verdicts.ts";
import { serveSite } from "../app/serve.ts";
import { Limits } from "../core/accounts/limits.ts";
import { joinAccounts } from "../core/accounts/join.ts";
import { madeUpAppId } from "../made-up/catalog.ts";
import { clearApps } from "../core/accounts/tidy.ts";
import { NO_CHANGES } from "../core/taste/changes.ts";
import { type Browser, HOME, newAddress, newNumber, openSite, type Site } from "./support/accounts.ts";
import { madeUpDatabase } from "./support/database.ts";

const sql = await madeUpDatabase();
let site: Site;
beforeAll(async () => { vi.stubEnv("STEAM_WEB_API_KEY", "made-up"); site = await openSite(sql); }, 60_000);
const callback = "http://127.0.0.1:3214/back";
const resource = HOME + "/mcp";
const metadata = { client_name: "Test reader", redirect_uris: [callback], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] };

async function start(browser: Browser, registered?: string) {
  const client_id = registered ?? (await (await browser.json("/oauth/register", metadata)).json()).client_id as string;
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = { client_id, resource, response_type: "code", redirect_uri: callback, code_challenge_method: "S256", code_challenge: challenge, state: "roundtrip" };
  const ask = (overrides = {}) => browser.get("/oauth/authorize?" + new URLSearchParams({ ...query, ...overrides }));
  return { ask, client_id, verifier };
}

async function consent(browser: Browser, scopes = ["list:read", "list:write"], registered?: string) {
  const { ask, client_id, verifier } = await start(browser, registered);
  expect((await ask()).status).toBe(303);
  if (!await browser.account()) {
    if (!(await browser.get("/connect")).headers.get("location")?.includes("sign-in")) throw new Error("Missing sign-in");
    await browser.comeByMail(newAddress());
  }
  const page = await (await browser.get("/connect")).text();
  const proof = /name="proof" value="([^"]+)"/.exec(page)?.[1];
  if (!proof) throw new Error("Missing consent form");
  const body = new URLSearchParams({ proof, allow: "yes" });
  for (const scope of scopes) body.append("scope", scope);
  const allow = () => browser.send("/oauth/answer", { method: "POST", headers: { origin: HOME }, body });
  const result = await allow();
  expect(result.status).toBe(200);
  expect((await allow()).status).toBe(400);
  const params = new URL((await result.json()).back).searchParams;
  expect(params.get("state")).toBe("roundtrip");
  const code = params.get("code");
  if (!code) throw new Error("Missing code");
  const redeem = (overrides = {}) => browser.press("/oauth/token", { client_id, grant_type: "authorization_code", resource, code, code_verifier: verifier, redirect_uri: callback, ...overrides });
  const refresh = (refresh_token: string, target: string | null = resource) => browser.press("/oauth/token", { client_id, grant_type: "refresh_token", ...(target !== null && { resource: target }), refresh_token });
  return { redeem, refresh, client_id };
}

const access = async (browser: Browser, scopes?: string[]): Promise<string> => (await (await (await consent(browser, scopes)).redeem()).json()).access_token;
const call = async (token: string, name: string, args: object = {}) => {
  const response = await site.browser().json("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
    { authorization: "Bearer " + token, accept: "application/json, text/event-stream" });
  expect(response.headers.get("cache-control")).toBe("no-store");
  if (response.status === 401) return "unauthorized";
  const { result } = await response.json();
  if (!result || result.isError) return "refused";
  return result.structuredContent;
};

test("only exact registered redirects, S256 and this resource, before and after consent", async () => {
  const browser = site.browser();
  for (const value of ["javascript:alert(1)", "http://example.org/back", "https://example.org/#fragment", "https://a@b.example/x"]) {
    expect((await browser.json("/oauth/register", { ...metadata, redirect_uris: [value] })).status).toBe(400);
  }
  const { ask } = await start(browser);
  for (const invalid of [{ redirect_uri: callback + "x" }, { code_challenge: "" }, { code_challenge_method: "plain" }, { resource: HOME }]) {
    expect((await ask(invalid)).status).toBe(400);
  }
  const { redeem, refresh } = await consent(browser);
  for (const invalid of [{ redirect_uri: callback + "x" }, { resource: HOME }, { code_verifier: "" }, { code_verifier: "a".repeat(43) }]) {
    expect((await redeem(invalid)).status).toBe(400);
  }
  const { access_token, refresh_token } = await (await redeem()).json();
  expect((await call(access_token, "read_list")).results).toEqual([]);
  const other = await site.browser().send("/mcp", { headers: { host: "localhost:15570", authorization: "Bearer " + access_token } });
  expect(other.status).toBe(401);
  await sql`update account_grants set access_until=now() where account_id=${await browser.account() ?? ""}`;
  expect(await call(access_token, "read_list")).toBe("unauthorized");
  const renewed = await (await refresh(refresh_token)).json();
  expect((await call(renewed.access_token, "read_list")).results).toEqual([]);
  await refresh(renewed.refresh_token);
  expect((await refresh(refresh_token)).status).toBe(400);
  expect(await call(renewed.access_token, "read_list")).toBe("unauthorized");
});

test("permissions and receipts stay with one account and app, disconnect and sign out elsewhere revoke access", async () => {
  const browser = site.browser();
  const reader = await access(browser, ["list:read"]);
  const writer = await access(browser, ["list:write"]);
  const other = await access(site.browser());
  const batch = randomUUID();
  const args = { batch, games: [{ id: 1, opinion: "fine" }] };
  expect(await call(reader, "save_games", args)).toBe("refused");
  expect(await call(writer, "read_list")).toBe("refused");
  expect((await call(writer, "save_games", args)).results[0].status).toBe("saved");
  expect((await call(other, "read_list")).results).toEqual([]);
  expect(await call(other, "undo_save", { batch })).toBe("refused");
  expect((await call(reader, "read_list")).results).toHaveLength(1);
  const [grant] = await sql<[{ id: string }]>`select id from account_grants where account_id=${await browser.account() ?? ""} and 'list:read'=any(scopes)`;
  await browser.press("/account", { do: "revoke", grant: grant.id });
  expect(await call(reader, "read_list")).toBe("unauthorized");
  await browser.press("/account", { do: "elsewhere" });
  expect(await call(writer, "save_games", args)).toBe("unauthorized");
  expect((await call(other, "read_list")).results).toEqual([]);
});

test("mixed batch, concurrent retries, paging and undo after another device changed one word", async () => {
  const browser = site.browser();
  const token = await access(browser);
  const batch = randomUUID();
  const games = [{ id: 1, state: "finished", opinion: "loved" }, { id: 2, opinion: "bad" }, null, { id: 2, state: "playing" }, { id: 2, state: "want" }, { id: 999999, opinion: "no" }];
  const save = () => call(token, "save_games", { games, batch });
  const pair = await Promise.all([save(), save()]);
  expect(pair.filter((r) => r.repeated)).toHaveLength(1);
  expect(pair[0].results.map((r: { status: string }) => r.status)).toEqual(["saved", "invalid", "invalid", "saved", "duplicate", "unknown_game"]);
  expect(await call(token, "save_games", { batch, games: games.slice(0, 1) })).toBe("refused");
  const page = await call(token, "read_list", { limit: 1 });
  expect(page.results[0]).toMatchObject({ id: 1, opinion: "loved", state: "finished" });
  expect((await call(token, "read_list", { after: page.next })).results[0].id).toBe(2);
  const now = Date.now();
  await browser.ask({ changes: { ...NO_CHANGES, games: [{ id: 1, verdict: "fine", base: 1, changed: now, at: now }] } });
  const undo = () => call(token, "undo_save", { batch });
  expect((await undo()).results[0].status).toBe("partly_undone");
  expect((await undo()).repeated).toBe(true);
  expect((await save()).undone).toBe(true);
  expect((await call(token, "read_list")).results).toEqual([expect.objectContaining({ id: 1, opinion: "fine", state: null })]);
  await sql`update account_batches set expires_at=now() where grant_id in (select id from account_grants where account_id=${await browser.account() ?? ""})`;
  await clearApps(sql);
  expect(await undo()).toBe("refused");
  expect(await save()).toBe("refused");
});

test("the router accepts full registration and tool bodies and stops at the next byte", async () => {
  const browser = site.browser();
  const register = JSON.stringify(metadata).padEnd(16_384);
  const post = (body: string) => browser.send("/oauth/register", { method: "POST", headers: { "content-type": "application/json" }, body });
  expect((await post(register)).status).toBe(201);
  expect((await post(register + " ")).status).toBe(413);
  const token = await access(browser);
  const headers = { "content-type": "application/json", authorization: "Bearer " + token, accept: "application/json, text/event-stream" };
  const games = Array.from({ length: 50 }, () => ({ name: "Ashfall", platform: "PC" }));
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "find_games", arguments: { games } } }).padEnd(65_536);
  const response = await browser.send("/mcp", { method: "POST", headers, body });
  expect((await response.json()).result.structuredContent.results).toHaveLength(50);
  expect((await browser.send("/mcp", { method: "POST", headers, body: body + " " })).status).toBe(400);
});

test("50 names, choices, links and credit without scores or unchecked IDs", async () => {
  const token = await access(site.browser());
  const games = Array.from({ length: 50 }, () => ({ name: "Ashfall", year: 2011, platform: "PC" }));
  const response = await call(token, "find_games", { games });
  expect(response.results).toHaveLength(50);
  expect(response.results[0].status).toBe("choose");
  expect(response.results[0].choices[0].url).toContain(HOME + "/game/");
  expect(response.credit.url).toContain("igdb.com");
  expect(JSON.stringify(response)).not.toContain("combined");
  expect(await call(token, "find_games", { games: [...games, games[0]] })).toBe("refused");
  const [{ igdb }] = await sql<[{ igdb: number }]>`select igdb_id as igdb from games where id=1`;
  await sql`insert into external_ids (game_id,source,external_id,decision,decided_by,reason,decided_at)
    values (1,'steam','2147483647','candidate','rule','Made up',now())`;
  const found = await call(token, "find_games", { games: [{ igdb }, { steam: 2147483647, name: "Ashfall" }, { steam: Number(madeUpAppId(igdb)) }] });
  expect(found.results[0].choices[0].id).toBe(1);
  expect(found.results[1].choices).toEqual([]);
  expect(found.results[2].choices[0].id).toBe(1);
});

test("logs and errors leave out credentials, bodies, query strings and addresses", async () => {
  const token = await access(site.browser());
  const lines: string[] = [];
  const server = serveSite({ en: site.build, de: site.build }, { assets: "nothing-here", log: (line) => lines.push(line) }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    const secret = "private-example";
    const response = await fetch(address + "/mcp", {
      method: "POST", headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
      body: JSON.stringify({ name: secret, opinion: secret, email: secret + "@example.com" }),
    });
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain(secret);
    const failed = await fetch(address + "/oauth/authorize?state=" + secret);
    expect(await failed.text()).not.toContain(secret);
    // Keep the original Host that the token was issued for while connecting to the ephemeral port.
    const send = (name: string) => new Promise<Response>((resolve, reject) => {
      const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { games: [{ name: secret }] } } });
      sendHttp(address + "/mcp", {
        method: "POST", headers: { authorization: "Bearer " + token, host: new URL(HOME).host, "content-type": "application/json",
          "content-length": Buffer.byteLength(body), accept: "application/json, text/event-stream" },
      }, (reply) => {
        let text = "";
        reply.setEncoding("utf8").on("data", (chunk) => { text += chunk; });
        reply.once("end", () => resolve(new Response(text, { status: reply.statusCode })));
      }).on("error", reject).end(body);
    });
    const searched = await send("find_games");
    expect(searched.status).toBe(200);
    expect(await searched.text()).not.toContain(secret);
    const bad = await send(secret);
    expect(await bad.text()).not.toContain(secret);
    expect(lines).toHaveLength(4);
    expect(lines.join(" ")).not.toContain(token);
    expect(lines.join(" ")).not.toMatch(/private-example|127\.0\.0\.1|@example/);
  } finally {
    server.close();
  }
});

test("the SDK negotiates the current MCP revision and lists only four tools", async () => {
  const token = await access(site.browser());
  const client = new Client({ name: "Test", version: "1" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
  const transport = new StreamableHTTPClientTransport(new URL(resource), {
    requestInit: { headers: { authorization: "Bearer " + token } },
    fetch: async (url, init) => {
      const request = new Request(url, init);
      request.headers.set("host", new URL(HOME).host);
      return site.handle(request);
    },
  });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual(["find_games", "read_list", "save_games", "undo_save"]);
    const result = await client.callTool({ name: "read_list", arguments: {} });
    expect(result.structuredContent).toMatchObject({ results: [] });
  } finally {
    await client.close();
  }
});

test("keeping a wish to play again and undoing it preserves both words", async () => {
  const token = await access(site.browser());
  const save = (batch: string, fields: object) => call(token, "save_games", { batch, games: [{ id: 1, ...fields }] });
  await save(randomUUID(), { state: "want" });
  const batch = randomUUID();
  await save(batch, { opinion: "loved", state: "want" });
  const first = async () => (await call(token, "read_list")).results[0];
  expect(await first()).toMatchObject({ opinion: "loved", state: "want" });
  await call(token, "undo_save", { batch });
  expect(await first()).toMatchObject({ opinion: null, state: "want" });
  const next = randomUUID();
  await save(next, { opinion: "fine" });
  expect(await first()).toMatchObject({ opinion: "fine", state: null });
  await call(token, "undo_save", { batch: next });
  expect(await first()).toMatchObject({ opinion: null, state: "want" });
});

test("only the player sees From Steam, including after an app saves and undoes an opinion", async () => {
  const browser = site.browser();
  const token = await access(browser);
  const account = await browser.account();
  const games: [number, number, number][] = [[1, 8472, 1234567890123], [2, 300, 1234567890123]];
  const saved = await browser.ask({ account, steam: { revision: 0, games } });
  expect(saved.status).toBe(200);
  const visible = async () => {
    const { form, steam } = await (await browser.ask({ account, steam: { revision: 0 } })).json();
    expect(steam.games).toEqual(games);
    return fromSteam(steam.games, { ...EMPTY_FORM, ...form });
  };
  expect(await visible()).toEqual(games);
  expect(await call(token, "read_list")).toEqual({ results: [], next: null, credit: expect.any(Object) });
  const batch = randomUUID();
  const result = await call(token, "save_games", { batch, games: [{ id: 1, opinion: "loved" }] });
  expect(result.results[0].status).toBe("saved");
  const list = await call(token, "read_list");
  expect(list.results).toEqual([expect.objectContaining({ id: 1, opinion: "loved", state: null })]);
  expect(await visible()).toEqual([games[1]]);
  const undo = await call(token, "undo_save", { batch });
  expect(undo.results[0].status).toBe("undone");
  expect(await visible()).toEqual(games);
  expect(await call(token, "read_list")).toEqual({ results: [], next: null, credit: expect.any(Object) });
  expect(JSON.stringify({ result, list, undo })).not.toMatch(/:8472|1234567890123|minutes|hours|imported/);
});

test("merging revokes both apps, and deleting the account removes new grants and receipts", async () => {
  const one = site.browser();
  const other = site.browser();
  await other.comeWith("steam", { id: newNumber() });
  const first = await access(one);
  const second = await access(other);
  const id = await one.account() ?? "";
  const secondId = await other.account() ?? "";
  await one.ask({ account: id, steam: { revision: 0, games: [[1, 100, 1]] } });
  await other.ask({ account: secondId, steam: { revision: 0, games: [[2, 200, 2]] } });
  expect(await joinAccounts(sql, id, secondId)).toBe(id);
  expect((await (await one.ask({ steam: { revision: 0 } })).json()).steam.games).toEqual([[2, 200, 2], [1, 100, 1]]);
  expect(await call(first, "read_list")).toBe("unauthorized");
  expect(await call(second, "read_list")).toBe("unauthorized");
  const token = await access(one);
  await call(token, "save_games", { batch: randomUUID(), games: [{ id: 1, opinion: "loved" }] });
  const [grant] = await sql<[{ id: string }]>`select id from account_grants where account_id=${id}`;
  const receipts = () => sql`select from account_batches where grant_id=${grant.id}`;
  expect(await receipts()).toHaveLength(1);
  await one.leave("delete");
  expect(await call(token, "read_list")).toBe("unauthorized");
  expect(await receipts()).toHaveLength(0);
  expect(await sql`select from account_lists where account_id in (${id}, ${secondId})`).toHaveLength(0);
});

test("search and write limits count rows across apps, with a separate chance to undo", async () => {
  const limits = new Limits(sql, process.env.GOODPLAY_SECRET ?? "");
  const browser = site.browser();
  const token = await access(browser);
  const another = await access(browser);
  const account = await browser.account() ?? "";
  const batch = randomUUID();
  await call(token, "save_games", { batch, games: [{ id: 1, opinion: "loved" }] });
  await limits.take("searches for", account, 999);
  await limits.take("writes for", account, 2998);
  expect(await call(another, "find_games", { games: [{ name: "Ashfall" }, { name: "Bees" }] })).toBe("refused");
  expect(await call(another, "save_games", { batch: randomUUID(), games: [{ id: 1, opinion: "no" }, { id: 2, opinion: "fine" }] })).toBe("refused");
  expect((await call(token, "undo_save", { batch })).results[0].status).toBe("undone");

});

test("opening consent, cancelling with a box checked or allowing nothing grants no access", async () => {
  const browser = await site.browser().comeByMail(newAddress());
  const { ask, client_id } = await start(browser);
  const grants = () => sql`select id from account_grants where client=${client_id}`;
  const answers: Record<string, string>[] = [{ allow: "no", scope: "list:read" }, { allow: "yes" }];
  for (const fields of answers) {
    await ask();
    const page = await (await browser.get("/connect")).text();
    const proof = /name="proof" value="([^"]+)"/.exec(page)?.[1] ?? "";
    expect(await grants()).toHaveLength(0);
    const response = await browser.press("/oauth/answer", { proof, ...fields });
    const params = new URL((await response.json()).back).searchParams;
    expect(params.get("error")).toBe("access_denied");
    expect(params.has("code")).toBe(false);
    expect(await grants()).toHaveLength(0);
  }
});

test("reconnecting replaces the old permissions with just the ones left checked", async () => {
  const browser = site.browser();
  const first = await consent(browser, ["list:read"]);
  const reader = await (await first.redeem()).json();
  expect(reader.scope).toBe("list:read");
  const next = await consent(browser, ["list:write"], first.client_id);
  const writer = await (await next.redeem()).json();
  expect(writer.scope).toBe("list:write");
  expect(await call(reader.access_token, "read_list")).toBe("unauthorized");
  expect(await call(writer.access_token, "read_list")).toBe("refused");
});

test("consent is bound to the browser request and the account that saw it", async () => {
  const browser = site.browser();
  const { ask } = await start(browser);
  await ask({ scope: "list:read" });
  await browser.comeByMail(newAddress());
  const page = await (await browser.get("/connect")).text();
  const proof = /name="proof" value="([^"]+)"/.exec(page)?.[1] ?? "";
  expect(proof).not.toBe("");
  const fields = { proof, allow: "yes", scope: "list:read" };
  expect((await browser.press("/oauth/answer", fields, { origin: "https://example.org" })).status).toBe(403);
  await browser.leave("out");
  await browser.comeByMail(newAddress());
  expect((await browser.press("/oauth/answer", fields)).status).toBe(400);
  const fresh = /name="proof" value="([^"]+)"/.exec(await (await browser.get("/connect")).text())?.[1] ?? "";
  expect(fresh).not.toBe("");
  expect((await browser.press("/oauth/answer", { ...fields, proof: fresh, scope: "list:write" })).status).toBe(400);
});

test.each(["elsewhere", "password"])("consent in flight when sessions end (%s) cannot grant access", async (how) => {
  const address = newAddress();
  const here = await site.browser().comeByMail(address);
  const other = await site.browser().comeByMail(address);
  const id = await here.account() ?? "";
  await (await start(other)).ask();
  const proof = /name="proof" value="([^"]+)"/.exec(await (await other.get("/connect")).text())?.[1] ?? "";
  let answer!: Promise<Response>;
  // Pause just after the route has read the session, before it takes the pending request.
  await sql.begin(async (tx) => {
    await tx`select from account_requests for update`;
    answer = other.press("/oauth/answer", { proof, allow: "yes", scope: "list:read" });
    await vi.waitUntil(async () => (await tx`select from pg_locks where relation='account_requests'::regclass and mode='RowExclusiveLock'
      and database=(select oid from pg_database where datname=current_database())`).count, { timeout: 5000 });
    if (how === "elsewhere") await here.press("/account", { do: how });
    else {
      const fresh = site.browser();
      await fresh.open(await fresh.tokenFor(address, { do: how, password: "a long and good password" }, "/sign-up"));
    }
  });
  expect((await answer).status).toBe(400);
  expect(await other.account()).toBeNull();
  expect(await sql`select from account_grants where account_id=${id}`).toHaveLength(0);
});

test("removing a sign-in method ends connected apps", async () => {
  const owner = await site.browser().comeByMail(newAddress());
  const other = site.browser();
  const id = newNumber();
  await owner.connect("discord", { id });
  await other.comeWith("discord", { id });
  const token = await access(other);
  await owner.press("/account", { do: "disconnect", way: "discord" });
  expect(await other.account()).toBeNull();
  expect(await call(token, "read_list")).toBe("unauthorized");
});

test("two exchanges of one code give one answer and end its tokens", async () => {
  const { redeem, refresh } = await consent(site.browser());
  const pair = await Promise.all([redeem(), redeem()]);
  expect(pair.map((r) => r.status).sort()).toEqual([200, 400]);
  const tokens = await pair.find((r) => r.ok)!.json();
  expect(await call(tokens.access_token, "read_list")).toBe("unauthorized");
  expect((await refresh(tokens.refresh_token)).status).toBe(400);
});

test("only the immediately preceding renewal can repeat its answer, for 30 seconds", async () => {
  const browser = site.browser();
  const { redeem, refresh } = await consent(browser);
  const { refresh_token } = await (await redeem()).json();
  const renewed = await (await refresh(refresh_token)).json();
  const again = await (await refresh(refresh_token)).json();
  expect(JSON.stringify(again) === JSON.stringify(renewed)).toBe(true);
  await sql`update account_grants set retry_until=now() where account_id=${await browser.account() ?? ""}`;
  expect((await refresh(refresh_token)).status).toBe(400);
  expect(await call(renewed.access_token, "read_list")).toBe("unauthorized");
});

test("renewal can omit our one resource but cannot name another", async () => {
  const { redeem, refresh } = await consent(site.browser());
  const { refresh_token } = await (await redeem()).json();
  expect((await refresh(refresh_token, HOME)).status).toBe(400);
  expect((await refresh(refresh_token, null)).status).toBe(200);
});

test("only loopback may change port between registration and authorization", async () => {
  const browser = site.browser();
  for (const host of ["http://localhost", "http://127.0.0.1", "http://[::1]", "https://example.org"]) {
    const redirect = host + ":3214/back";
    const { client_id } = await (await browser.json("/oauth/register", { ...metadata, redirect_uris: [redirect] })).json();
    const { ask } = await start(browser, client_id);
    expect((await ask({ redirect_uri: host + ":4444/back" })).status).toBe(host.startsWith("http:") ? 303 : 400);
    expect((await ask({ redirect_uri: host + ":4444/other" })).status).toBe(400);
  }
  const { redeem } = await consent(browser);
  expect((await redeem({ redirect_uri: callback.replace("3214", "4444") })).status).toBe(400);
});

const rpc = (token: string, method: string, version = "2026-07-28", headers = {}, browser = site.browser()) =>
  browser.json("/mcp", {
    jsonrpc: "2.0", id: 1, method, params: {
      ...(method === "subscriptions/listen" && { notifications: { toolsListChanged: true } }),
      _meta: { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientInfo": { name: "Reader", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} },
    },
  }, { authorization: "Bearer " + token, accept: "application/json, text/event-stream", "mcp-protocol-version": version, "mcp-method": method, ...headers });

test("MCP uses the bearer token across origins, never the browser cookie", async () => {
  const browser = site.browser();
  const token = await access(browser);
  const headers = { origin: "https://example.org" };
  expect((await rpc(token, "tools/list", undefined, headers)).status).toBe(200);
  expect((await rpc("", "tools/list", undefined, headers, browser)).status).toBe(401);
});

test("subscription requests never open a stream", async () => {
  const response = await rpc(await access(site.browser()), "subscriptions/listen");
  await response.body?.cancel();
  expect(response.status).toBe(400);
});

test("version negotiation keeps supported revisions without echoing input", async () => {
  const response = await rpc(await access(site.browser()), "server/discover", "2027-01-01");
  const { error } = await response.json();
  expect(error.data?.supported).toContain("2026-07-28");
  expect(JSON.stringify(error)).not.toContain("2027-01-01");
});

test("failed calls on a shared network leave room for connected people", async () => {
  const browser = site.browser();
  const token = await access(browser);
  const limits = new Limits(sql, process.env.GOODPLAY_SECRET ?? "");
  await limits.take("calls from", browser.network, 1200);
  expect((await rpc("", "tools/list", undefined, {}, browser)).status).toBe(429);
  expect((await rpc(token, "tools/list", undefined, {}, browser)).status).toBe(200);
});

test("renewals count against their own permission", async () => {
  const browser = site.browser();
  const { redeem, refresh } = await consent(browser);
  const { refresh_token } = await (await redeem()).json();
  const limits = new Limits(sql, process.env.GOODPLAY_SECRET ?? "");
  await limits.take("oauth from", browser.network, 300);
  const renewed = await refresh(refresh_token);
  expect(renewed.status).toBe(200);
  const [grant] = await sql<[{ id: string }]>`select id from account_grants where account_id=${await browser.account() ?? ""}`;
  await limits.take("renewals for", grant.id, 12);
  expect((await refresh((await renewed.json()).refresh_token)).status).toBe(429);
});

test("registrations allow shared addresses and keep a network budget", async () => {
  const limits = new Limits(sql, process.env.GOODPLAY_SECRET ?? "");
  const browser = site.browser();
  await limits.take("apps from", browser.network, 60);
  expect((await browser.json("/oauth/register", metadata)).status).toBe(201);
  await limits.take("apps from", browser.network, 600);
  expect((await browser.json("/oauth/register", metadata)).status).toBe(429);
});

test("reconnecting the same client keeps undo and prevents repeating a save over a device edit", async () => {
  const browser = site.browser();
  const first = await consent(browser);
  const token = await (await first.redeem()).json();
  const batch = randomUUID();
  const args = { batch, games: [{ id: 1, opinion: "loved" }, { id: 2, state: "playing" }] };
  await call(token.access_token, "save_games", args);
  const now = Date.now();
  await browser.ask({ changes: { ...NO_CHANGES, games: [{ id: 1, verdict: "no", base: 1, changed: now, at: now }] } });
  const next = await consent(browser, undefined, first.client_id);
  const { access_token } = await (await next.redeem()).json();
  expect((await first.refresh(token.refresh_token)).status).toBe(400);
  expect((await call(access_token, "save_games", args)).repeated).toBe(true);
  expect((await call(access_token, "undo_save", { batch })).results.map((r: { status: string }) => r.status)).toEqual(["changed_since", "undone"]);
  expect((await call(access_token, "read_list")).results).toEqual([expect.objectContaining({ opinion: "no" })]);
});

test("undo restores the original time of a wish to play", async () => {
  const browser = site.browser();
  const token = await access(browser);
  const at = Date.now() - 60000;
  await browser.ask({ changes: { ...NO_CHANGES, states: [{ id: 2, state: "want", base: 0, at, changed: at }] } });
  const id = await browser.account() ?? "";
  const wish = () => sql`select state,said_at from account_states where account_id=${id} and game_id=2`;
  const before = await wish();
  const batch = randomUUID();
  await call(token, "save_games", { batch, games: [{ id: 2, opinion: "fine" }] });
  await call(token, "undo_save", { batch });
  expect(await wish()).toEqual(before);
});

test("games reach apps without hidden controls or changes of direction", async () => {
  const token = await access(site.browser());
  const batch = randomUUID();
  await sql`update catalog set name=${"A\u200bsh\u202efa\u2066ll\ufeff"} where game_id=1`;
  const saved = await call(token, "save_games", { batch, games: [{ id: 1, opinion: "fine" }] });
  expect(saved.results[0].name).toBe("Ashfall");
});

test("the desktop callback supplied alongside a web callback must match exactly", async () => {
  const browser = site.browser();
  const desktop = "cursor://anysphere.cursor-mcp/oauth/callback";
  const registration = await browser.json("/oauth/register", { ...metadata, redirect_uris: ["https://example.org/back", desktop] });
  expect(registration.status).toBe(201);
  const { ask } = await start(browser, (await registration.json()).client_id);
  expect((await ask({ redirect_uri: desktop })).status).toBe(303);
  expect((await ask({ redirect_uri: desktop + "/other" })).status).toBe(400);
});

test("two tools across apps on an account can run or wait, the third gets a retry time", async () => {
  const browser = site.browser();
  const first = await access(browser);
  const second = await access(browser);
  const account = await browser.account() ?? "";
  const games = await sql<{ id: number }[]>`select game_id as id from catalog order by game_id limit 3`;
  const save = (token: string, id: number) => browser.json("/mcp", {
    jsonrpc: "2.0", id, method: "tools/call", params: { name: "save_games", arguments: { batch: randomUUID(), games: [{ id: games[id - 1]!.id, opinion: "fine" }] } },
  }, { authorization: "Bearer " + token, accept: "application/json, text/event-stream" });
  // Hold one list still. The refusal must arrive before either accepted call can finish.
  const calls: Promise<Response>[] = [];
  let refused: Response | undefined;
  await sql.begin(async (tx) => {
    await tx`insert into account_lists (account_id) values (${account}) on conflict do nothing`;
    await tx`select from account_lists where account_id=${account} for update`;
    calls.push(save(first, 1), save(second, 2), save(first, 3));
    const timeout = AbortSignal.timeout(1500);
    refused = await Promise.race([...calls, new Promise<undefined>((resolve) => timeout.addEventListener("abort", () => resolve(undefined)))]);
  });
  const answers = await Promise.all(calls);
  expect(refused?.status).toBe(429);
  expect(refused?.headers.get("retry-after")).toBe("2");
  expect((await refused!.json()).error.message).toMatch(/retry/i);
  expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 429]);
  for (const response of answers.filter((r) => r.ok)) {
    expect((await response.json()).result.structuredContent?.results?.[0]?.status).toBe("saved");
  }
  expect((await call(first, "read_list")).results).toHaveLength(2);
});

test.each(["2025-11-25", "2026-07-28"])("a disconnected save holds its turn until the list is written (%s)", async (version) => {
  const browser = site.browser();
  const token = await access(browser);
  const account = await browser.account() ?? "";
  await sql`insert into account_lists (account_id) values (${account}) on conflict do nothing`;
  const gone = new AbortController();
  const headers = { authorization: "Bearer " + token, accept: "application/json, text/event-stream" };
  const read = () => browser.json("/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "read_list", arguments: {} } }, headers);
  const reads: Promise<Response>[] = [];
  let save!: Promise<unknown>;
  const first = await sql.begin(async (tx) => {
    await tx`select from account_lists where account_id=${account} for update`;
    const args = { batch: randomUUID(), games: [{ id: 1, opinion: "fine" }] };
    const modern = version === "2026-07-28";
    const meta = { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientInfo": { name: "Reader", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
    save = browser.send("/mcp", {
      method: "POST", signal: gone.signal,
      headers: { ...headers, "content-type": "application/json", "mcp-protocol-version": version, ...(modern && { "mcp-method": "tools/call", "mcp-name": "save_games" }) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "save_games", arguments: args, ...(modern && { _meta: meta }) } }),
    }).catch(() => null);
    // Disconnect only once the save is actually waiting on our lock.
    await vi.waitUntil(async () => (await tx`select from pg_locks where not granted and pg_backend_pid()=any(pg_blocking_pids(pid))`).count, { timeout: 5000 });
    gone.abort();
    reads.push(read(), read());
    return (await Promise.race(reads)).status;
  });
  await save;
  const replies = await Promise.all(reads);
  expect(first).toBe(429);
  expect(replies.map((r) => r.status).sort()).toEqual([200, 429]);
  const { result } = await replies.find((r) => r.ok)!.json();
  expect(result.structuredContent.results[0]).toMatchObject({ id: 1, opinion: "fine" });
});

test("a save that times out releases its turn and can be retried", async () => {
  const browser = site.browser();
  const token = await access(browser);
  const account = await browser.account() ?? "";
  const args = { batch: randomUUID(), games: [{ id: 1, opinion: "fine" }] };
  await sql.begin(async (tx) => {
    await tx`insert into account_lists (account_id) values (${account}) on conflict do nothing`;
    await tx`select from account_lists where account_id=${account} for update`;
    expect(await call(token, "save_games", args)).toBe("refused");
  });
  expect((await call(token, "save_games", args)).results[0].status).toBe("saved");
}, 15000);

test("registration warns once with totals only, leaving room after five busy networks", async () => {
  const limits = new Limits(sql, process.env.GOODPLAY_SECRET ?? "");
  const clear = () => sql`delete from account_tries where key=${limits.key("apps of all", "all")}`;
  await clear();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    await limits.take("apps of all", "all", 3000);
    expect((await site.browser().json("/oauth/register", metadata)).status).toBe(201);
    await limits.take("apps of all", "all", 20998);
    expect(log).not.toHaveBeenCalled();
    for (let i = 0; i < 2; i++) expect((await site.browser().json("/oauth/register", metadata)).status).toBe(201);
    await limits.take("apps of all", "all", 5999);
    expect((await site.browser().json("/oauth/register", metadata)).status).toBe(429);
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^\S+ Warning: MCP registrations 24000 of 30000$/));
  } finally {
    log.mockRestore();
    await clear();
  }
});

test("an unused registration still works the next day", async () => {
  const browser = site.browser();
  const { ask, client_id } = await start(browser);
  await sql`update account_clients set expires_at=expires_at-interval '23 hours 59 minutes' where id=${client_id}`;
  await clearApps(sql);
  expect((await ask()).status).toBe(303);
});

test("a registration covers a consent already underway and its code exchange", async () => {
  const browser = site.browser();
  const { client_id, ask } = await start(browser);
  await sql`update account_clients set expires_at=now()+interval '1 minute' where id=${client_id}`;
  expect((await ask()).status).toBe(303);
  const covered = await sql`select from account_clients c join account_requests r on r.client=c.id
    where c.id=${client_id} and c.expires_at >= r.expires_at + interval '2 minutes'`;
  expect(covered.count).toBe(1);
});

test("a second window renewing just after first use gets no token and leaves the permission and undo intact", async () => {
  const { redeem, refresh } = await consent(site.browser());
  const original = await (await redeem()).json();
  const batch = randomUUID();
  await call(original.access_token, "save_games", { batch, games: [{ id: 1, opinion: "fine" }] });
  const renewed = await (await refresh(original.refresh_token)).json();
  expect((await rpc(renewed.access_token, "tools/list")).status).toBe(200);

  const late = await refresh(original.refresh_token);
  expect(late.status).toBe(400);
  expect(await late.json()).toEqual({ error: "invalid_grant" });
  expect((await rpc(renewed.access_token, "tools/list")).status).toBe(200);
  expect((await call(renewed.access_token, "undo_save", { batch })).results[0].status).toBe("undone");
  expect((await refresh(renewed.refresh_token)).status).toBe(200);
});

test("after first use the previous token still ends the permission once 30 seconds pass", async () => {
  const browser = site.browser();
  const { redeem, refresh } = await consent(browser);
  const original = await (await redeem()).json();
  const renewed = await (await refresh(original.refresh_token)).json();
  expect((await rpc(renewed.access_token, "tools/list")).status).toBe(200);
  await sql`update account_grants set retry_until=now() where account_id=${await browser.account() ?? ""}`;
  expect((await refresh(original.refresh_token)).status).toBe(400);
  expect((await rpc(renewed.access_token, "tools/list")).status).toBe(401);
  expect((await refresh(renewed.refresh_token)).status).toBe(400);
});

test("unreadable and invalid renewal requests count once each", async () => {
  const browser = site.browser();
  const limits = new Limits(sql, process.env.GOODPLAY_SECRET ?? "");
  const tries = async () => Number((await sql`select tries from account_tries where key=${limits.key("calls from", browser.network)}`)[0]?.tries ?? 0);
  for (const [index, client_id] of ["a\0b", "ab"].entries()) {
    const response = await browser.press("/oauth/token", { client_id, grant_type: "refresh_token", resource, refresh_token: "unused" });
    expect(response.status).toBe(400);
    expect(await tries()).toBe(index + 1);
  }
});

test("a colon in the app name is ordinary text", async () => {
  const name = "Test: Desktop";
  const response = await site.browser().json("/oauth/register", { ...metadata, client_name: name });
  expect(response.status).toBe(201);
  expect((await response.json()).client_name).toBe(name);
});

test("a loopback callback may omit the root slash", async () => {
  const browser = site.browser();
  for (const host of ["127.0.0.1", "localhost", "[::1]"]) {
    const uri = "http://" + host + ":33418";
    const registration = await browser.json("/oauth/register", { ...metadata, redirect_uris: [uri] });
    expect(registration.status).toBe(201);
    const { ask } = await start(browser, (await registration.json()).client_id);
    expect((await ask({ redirect_uri: uri.replace("33418", "4444") })).status).toBe(303);
    expect((await ask({ redirect_uri: uri + "/other" })).status).toBe(400);
  }
});

test("registration returns only supported grant types", async () => {
  const response = await site.browser().json("/oauth/register", { ...metadata, grant_types: [...metadata.grant_types, "another_grant"] });
  expect(response.status).toBe(201);
  expect((await response.json()).grant_types).toEqual(metadata.grant_types);
});
