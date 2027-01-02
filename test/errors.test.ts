import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { afterEach, describe, expect, test, vi } from "vitest";
import { noteNavigation, reportBrowserError, resetBrowserErrors, startBrowserErrors } from "../app/browser-errors.ts";
import { policyFor } from "../app/policy.ts";
import { ERRORS_LIVE, ERRORS_ORIGIN, groupKey, isNoiseError, parseStack, scrubText, scrubUrl, type ErrorEventPayload } from "../core/errors-config.ts";
import { errorsEnabled, reportServerError, resetErrorSender } from "../core/errors.ts";
import { currentRequestId, newRequestId, withRequestId } from "../core/request-id.ts";
import { OWNER } from "./support/owner.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();

interface Received {
  header: { event_id: string };
  item: { type: string };
  payload: ErrorEventPayload;
}

async function startReceiver(handler?: (req: IncomingMessage, res: ServerResponse, body: string) => void) {
  const received: Received[] = [];
  const rawCount = { n: 0 };
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      rawCount.n += 1;
      const body = Buffer.concat(chunks).toString("utf8");
      if (handler) return handler(req, res, body);
      const [h, i, p] = body.split("\n");
      received.push({ header: JSON.parse(h!), item: JSON.parse(i!), payload: JSON.parse(p!) });
      res.writeHead(200, { "content-type": "application/json" }).end('{"id":"ok"}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${port}/api/2/envelope/?sentry_key=test`,
    received,
    rawCount,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetErrorSender();
  resetBrowserErrors();
  for (const fn of cleanups.splice(0).toReversed()) await fn();
});

describe("error reporting switch, scrubbing and stack order", () => {
  test("is off by default until ERRORS_LIVE is flipped", () => {
    expect(ERRORS_LIVE).toBe(false);
    expect(errorsEnabled()).toBe(false);
  });

  test("keeps search words while scrubbing private list links, sign-in links, passwords, cookies and emails", () => {
    expect(scrubUrl("https://goodplay.gg/games?q=dune&side=critics")).toBe("https://goodplay.gg/games?q=dune&side=critics");
    expect(scrubUrl("https://goodplay.gg/shared-list/secret-tok")).toBe("https://goodplay.gg/shared-list");
    expect(scrubUrl("https://goodplay.gg/shared-list/public-tok", "public-tok")).toBe("https://goodplay.gg/shared-list/public-tok");
    expect(scrubUrl("https://goodplay.gg/sign-in/callback/google?code=abc&state=xyz")).toBe("https://goodplay.gg/sign-in/callback");
    expect(scrubUrl("https://goodplay.gg/sign-in/mail#secret-mail-token")).toBe("https://goodplay.gg/sign-in/mail");
    expect(scrubUrl("https://goodplay.gg/lists?share=trip-secret&q=ok")).toBe("https://goodplay.gg/lists?q=ok");

    const scrubbed = scrubText("Failed for alice@example.com with Bearer tok123 password=pw1 goodplay.session_token=sess9 /shared-list/priv1");
    expect(scrubbed).not.toMatch(/alice@example\.com|tok123|pw1|sess9|priv1/);
    expect(scrubbed).toContain("[Filtered]");

    // The list before this one was public.
    expect(scrubUrl("/de/shared-list/private-tok", "public-tok")).toBe("/de/shared-list");
    expect(scrubUrl("/shared%2Dlist/private-tok")).toBe("/shared-list");
    expect(scrubUrl("/sign-in?to=%2Fshared-list%2Fprivate-tok")).toBe("/sign-in?to=%2Fshared-list");
    expect(scrubUrl("/games?q=alice%40example.com&side=critics")).toBe("/games?side=critics");
  });

  test.each([
    "Steam answers https://api.example/games?key=SECRET&steamid=1 with 500",
    `connect postgres:${"//"}site:SECRET@database:5432/goodplay`,
    'The answer was {"token":"SECRET"}',
    "cookie: a=b; session=SECRET",
    "authorization: Basic SECRET",
    "No page at /sign-in/callback/google?code=SECRET&state=1",
    "No page at https://goodplay.gg/sign-in/mail#SECRET",
    "https://goodplay.gg/de/shared-list/SECRET is gone",
  ])("leaves the secret out of: %s", (text) => {
    expect(scrubText(text)).not.toContain("SECRET");
  });

  test("keeps what an error says, and takes no time for a long one", () => {
    for (const text of ["Cannot read properties of undefined (reading 'name')", "No games for hollow knight", "duplicate key value violates unique constraint \"games_pkey\""]) expect(scrubText(text)).toBe(text);
    const start = performance.now();
    for (const text of ["a".repeat(1_000_000), "at ".repeat(300_000), `at ${"( ".repeat(200_000)}`, "token".repeat(200_000), "https://a/?".repeat(90_000)]) {
      scrubText(text);
      parseStack(text);
    }
    expect(performance.now() - start).toBeLessThan(500);
  });

  test("filters noise from browser extensions, aborted requests and self-errors", () => {
    const abort = new Error("The user aborted a request");
    abort.name = "AbortError";
    expect(isNoiseError(abort)).toBe(true);
    expect(isNoiseError(new Error("ResizeObserver loop limit exceeded"))).toBe(true);
    expect(isNoiseError(new Error("Script error."), "")).toBe(true);
    expect(isNoiseError(new Error("boom"), "at fn (chrome-extension://abcd/content.js:10:2)")).toBe(true);
    expect(isNoiseError(new Error("boom"), "at fn (moz-extension://abcd/content.js:10:2)")).toBe(true);
    expect(isNoiseError(new Error("Failed to fetch https://errors.alperortac.com/api/2/envelope/"))).toBe(true);
    expect(isNoiseError(new DOMException("The operation was aborted due to timeout", "TimeoutError"))).toBe(false);
    expect(isNoiseError(new TypeError("Cannot read cover"), "at render (/app/routes/game.tsx:12:4)")).toBe(false);
  });

  test("orders stack frames oldest first and error place last, and groups ignoring numbers/IDs", () => {
    const frames = parseStack("Error: boom\n    at inner (/app/search.ts:41:9)\n    at outer (/app/route.ts:10:3)");
    expect(frames).toEqual([
      { filename: "/app/route.ts", function: "outer", lineno: 10, colno: 3, in_app: true },
      { filename: "/app/search.ts", function: "inner", lineno: 41, colno: 9, in_app: true },
    ]);
    expect(parseStack("    at run (file:///goodplay/builds/1/server/index.js:3:4)\n    at node:internal/process:1:2")).toMatchObject([{ filename: "node:internal/process", in_app: false }, { filename: "/goodplay/builds/1/server/index.js", in_app: true }]);
    expect(groupKey("site", "Error", "game 123 failed", "/games")).toBe(groupKey("site", "Error", "game 999 failed", "/games"));
  });

  test("policyFor allows only errors.alperortac.com in connect-src when enabled", () => {
    const off = policyFor("n1", { isDev: false, visits: null, errors: null });
    expect(off).not.toContain("errors.alperortac.com");
    const on = policyFor("n1", { isDev: false, visits: null, errors: ERRORS_ORIGIN });
    expect(on).toContain(`connect-src 'self' ${ERRORS_ORIGIN};`);
  });
});

describe("server and upkeep error sender against a local receiver", () => {
  test("sends valid 3-line GlitchTip envelopes for site and upkeep errors with rid, release, user.id and tags", async () => {
    const receiver = await startReceiver();
    cleanups.push(receiver.close);
    vi.stubEnv("GOODPLAY_ERRORS_URL", receiver.url);
    vi.stubEnv("SOURCE_COMMIT", "abcdef1234567890");

    const rid = newRequestId();
    withRequestId(rid, () => {
      expect(currentRequestId()).toBe(rid);
      const err = Object.assign(new Error("search took too long for alice@example.com"), { code: "57014" });
      reportServerError(err, {
        part: "site",
        language: "de",
        sid: "visit-1",
        userId: "acc_42",
        request: { url: "https://goodplay.gg/de/games?q=dune&token=secret", method: "GET", userAgent: "TestBrowser/1.0" },
      });
    });

    reportServerError(new Error("Steam refused 10 times"), { part: "upkeep", job: "steam", code: "failed" });

    await vi.waitFor(() => expect(receiver.received).toHaveLength(2));
    const [site, upkeep] = receiver.received;
    expect(site!.header.event_id).toMatch(/^[0-9a-f]{32}$/);
    expect(site!.item).toEqual({ type: "event" });
    expect(site!.payload).toMatchObject({
      platform: "node",
      release: "abcdef1",
      user: { id: "acc_42" },
      tags: { part: "site", language: "de", rid, sid: "visit-1", code: "57014" },
      request: { url: "https://goodplay.gg/de/games?q=dune", method: "GET", headers: { "User-Agent": "TestBrowser/1.0" } },
      transaction: "/de/games",
    });
    expect(site!.payload.tags.session_id).toBeUndefined();
    expect(site!.payload.exception.values[0].value).not.toContain("alice@example.com");
    expect(upkeep!.payload).toMatchObject({
      platform: "node",
      tags: { part: "upkeep", job: "steam", code: "failed" },
      transaction: "upkeep:steam",
    });
  });

  test("deduplicates identical error groups, caps at 120/min, waits on 429 and never retries 400/403/413", async () => {
    const receiver = await startReceiver();
    cleanups.push(receiver.close);
    vi.stubEnv("GOODPLAY_ERRORS_URL", receiver.url);

    // Same group with different IDs -> sent once.
    reportServerError(new Error("game 101 broke"), { part: "site", request: { url: "https://goodplay.gg/games" } });
    reportServerError(new Error("game 202 broke"), { part: "site", request: { url: "https://goodplay.gg/games" } });
    await vi.waitFor(() => expect(receiver.received).toHaveLength(1));

    // Cap at 120/min across distinct groups.
    for (let i = 0; i < 130; i += 1) {
      reportServerError(new Error(`distinct failure alpha-${String.fromCharCode(65 + (i % 26))}-${String.fromCharCode(65 + Math.floor(i / 26))}`), { part: "site" });
    }
    await vi.waitFor(() => expect(receiver.received).toHaveLength(120), { timeout: 3_000 });
    await new Promise((r) => setTimeout(r, 80));
    expect(receiver.received).toHaveLength(120);

    // 429 Retry-After pauses sending.
    resetErrorSender();
    const rateLimited = await startReceiver((_req, res) => {
      res.writeHead(429, { "retry-after": "60" }).end();
    });
    cleanups.push(rateLimited.close);
    vi.stubEnv("GOODPLAY_ERRORS_URL", rateLimited.url);
    reportServerError(new Error("first hit"), { part: "site" });
    await vi.waitFor(() => expect(rateLimited.rawCount.n).toBe(1));
    reportServerError(new Error("second hit after 429"), { part: "site" });
    await new Promise((r) => setTimeout(r, 80));
    expect(rateLimited.rawCount.n).toBe(1);

    // 400/403/413 never retried.
    for (const status of [400, 403, 413]) {
      resetErrorSender();
      const rejector = await startReceiver((_req, res) => {
        res.writeHead(status).end();
      });
      cleanups.push(rejector.close);
      vi.stubEnv("GOODPLAY_ERRORS_URL", rejector.url);
      reportServerError(new Error(`status ${status}`), { part: "site" });
      await vi.waitFor(() => expect(rejector.rawCount.n).toBe(1));
      await new Promise((r) => setTimeout(r, 50));
      expect(rejector.rawCount.n).toBe(1);
    }
  });
});

describe("browser error sender", () => {
  test("sends browser errors with breadcrumbs, sid, user.id, rid, debug_meta and caps per visit", async () => {
    const receiver = await startReceiver();
    cleanups.push(receiver.close);

    const listeners = new Map<string, ((event: unknown) => void)[]>();
    const fakeWindow = {
      goodplayErrorsUrl: receiver.url,
      goodplayAccount: "acc_77",
      addEventListener: (type: string, fn: (event: unknown) => void) => {
        listeners.set(type, [...(listeners.get(type) ?? []), fn]);
      },
    };
    const fakeDocument = {
      querySelector: () => null,
      addEventListener: () => {},
    };
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("document", fakeDocument);
    vi.stubGlobal("location", new URL("https://goodplay.gg/games?q=hollow&token=secret"));
    vi.stubGlobal("_sentryDebugIds", { "Error\n    at app (https://goodplay.gg/assets/base-1.js:1:1)": "dbg-1234" });

    startBrowserErrors();
    noteNavigation("https://goodplay.gg/feel/cozy");
    const err = new TypeError("Cannot read cover");
    err.stack = "TypeError: Cannot read cover\n    at card (https://goodplay.gg/assets/base-1.js:12:4)";
    reportBrowserError(err, { rid: "req-abc123" });
    // Duplicate in same visit is dropped.
    reportBrowserError(new TypeError("Cannot read cover"), { rid: "req-abc123" });

    // Unhandled rejection is captured too.
    for (const fn of listeners.get("unhandledrejection") ?? []) fn({ reason: new Error("promise failed") });

    await vi.waitFor(() => expect(receiver.received).toHaveLength(2));
    const first = receiver.received[0]!.payload;
    expect(first).toMatchObject({
      platform: "javascript",
      user: { id: "acc_77" },
      tags: { part: "site", language: "en", rid: "req-abc123" },
      request: { url: "https://goodplay.gg/games?q=hollow" },
      debug_meta: { images: [{ type: "sourcemap", code_file: "https://goodplay.gg/assets/base-1.js", debug_id: "dbg-1234" }] },
    });
    expect(first.tags.sid).toMatch(/^[0-9a-f]{12}$/);
    expect(first.tags.session_id).toBeUndefined();
    expect(first.breadcrumbs?.values.length).toBeGreaterThanOrEqual(1);
    expect(receiver.received[1]!.payload.exception.values[0].value).toBe("promise failed");
  });
});

describe("privacy page and error page request ID", () => {
  test("privacy page says nothing of errors while none are sent", async () => {
    for (const [k, v] of Object.entries({ ...OWNER, GOODPLAY_SECRET: "x".repeat(32), GOODPLAY_URL: "https://goodplay.gg" })) vi.stubEnv(k, v);
    const answer = await (await openSite(sql, "en"))("/privacy");
    expect(answer.headers.get("content-security-policy")).not.toContain("errors.");
    expect(await answer.text()).not.toMatch(/errors\.alperortac|error report/);
  }, 60_000);

  test("privacy page names errors.alperortac.com in English and German, and responses carry X-Request-Id", async () => {
    for (const [k, v] of Object.entries({ ...OWNER, GOODPLAY_SECRET: "x".repeat(32), GOODPLAY_URL: "https://goodplay.gg" })) vi.stubEnv(k, v);
    vi.stubEnv("GOODPLAY_ERRORS_URL", "http://127.0.0.1:9");
    const en = await openSite(sql, "en");
    const de = await openSite(sql, "de");
    const enResp = await en("/privacy");
    const deResp = await de("/de/privacy");
    expect(enResp.headers.get("x-request-id")).toMatch(/^req-[0-9a-f]{12}$/);
    const enHtml = await enResp.text();
    const deHtml = await deResp.text();
    expect(enHtml).toContain("errors.alperortac.com");
    expect(enHtml).toContain("90 days");
    expect(deHtml).toContain("errors.alperortac.com");
    expect(deHtml).toContain("90 Tagen");
  }, 60_000);
});
