import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { request as sendHttp } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { beforeAll, expect, test } from "vitest";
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
beforeAll(async () => { site = await openSite(sql); }, 60_000);
const callback = "http://127.0.0.1:3214/back";
const resource = HOME + "/mcp";
const metadata = { client_name: "Test reader", redirect_uris: [callback], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] };

async function start(browser: Browser) {
  const { client_id } = await (await browser.json("/oauth/register", metadata)).json();
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = { client_id, resource, response_type: "code", redirect_uri: callback, code_challenge_method: "S256", code_challenge: challenge, state: "roundtrip" };
  const ask = (overrides = {}) => browser.get("/oauth/authorize?" + new URLSearchParams({ ...query, ...overrides }));
  return { ask, client_id, verifier };
}

async function consent(browser: Browser, scopes = ["list:read", "list:write"]) {
  const { ask, client_id, verifier } = await start(browser);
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
  const refresh = (refresh_token: string) => browser.press("/oauth/token", { client_id, grant_type: "refresh_token", resource, refresh_token });
  return { redeem, refresh };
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
  for (const invalid of [{ redirect_uri: callback + "x" }, { redirect_uri: callback.replace("3214", "3215") }, { code_challenge: "" }, { code_challenge_method: "plain" }, { resource: HOME }]) {
    expect((await ask(invalid)).status).toBe(400);
  }
  const { redeem, refresh } = await consent(browser);
  for (const invalid of [{ redirect_uri: callback + "x" }, { resource: HOME }, { code_verifier: "" }, { code_verifier: "a".repeat(43) }]) {
    expect((await redeem(invalid)).status).toBe(400);
  }
  const [first, second] = await Promise.all([redeem(), redeem()]);
  expect([first.status, second.status].sort()).toEqual([200, 400]);
  const { access_token, refresh_token } = await (first.ok ? first : second).json();
  expect((await call(access_token, "read_list")).results).toEqual([]);
  const other = await site.browser().send("/mcp", { headers: { host: "localhost:15570", authorization: "Bearer " + access_token } });
  expect(other.status).toBe(401);
  await sql`update account_grants set access_until=now() where account_id=${await browser.account() ?? ""}`;
  expect(await call(access_token, "read_list")).toBe("unauthorized");
  const renewed = await (await refresh(refresh_token)).json();
  expect((await call(renewed.access_token, "read_list")).results).toEqual([]);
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
  const server = serveSite(site.build, { assets: "nothing-here", log: (line) => lines.push(line) }).listen(0, "127.0.0.1");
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

test("merging revokes both apps, and deleting the account removes new grants and receipts", async () => {
  const one = site.browser();
  const other = site.browser();
  await other.comeWith("steam", { id: newNumber() });
  const first = await access(one);
  const second = await access(other);
  const id = await one.account() ?? "";
  expect(await joinAccounts(sql, id, await other.account() ?? "")).toBe(id);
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
  await limits.take("apps from", browser.network, 60);
  expect((await browser.json("/oauth/register", metadata)).status).toBe(429);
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
