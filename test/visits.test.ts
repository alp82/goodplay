import { runInNewContext } from "node:vm";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { EVENTS, noteAccount, noteEvent, noteNothing, noteSearch, sourceOf, type EventName, type EventProps } from "../app/insight.ts";
import { madeUpDatabase } from "./support/database.ts";
import { OWNER } from "./support/owner.ts";
import { openSite } from "./support/pages.ts";

const REAL = "https://goodplay.gg";
const API = "https://a.alperortac.com/api/";
const TAG = `<script src="${API}script.js" data-site-id="9b7d5d8ba833" defer=""></script>`;
const sql = await madeUpDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  open = await openSite(sql);
}, 60_000);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function pageAt(home: string, path: string) {
  for (const [name, value] of Object.entries({ ...OWNER, GOODPLAY_SECRET: "x".repeat(32), GOODPLAY_URL: home })) vi.stubEnv(name, value);
  const answer = await open(path);
  const policy = new Map((answer.headers.get("content-security-policy") ?? "").split("; ").map((rule) => [rule.split(" ")[0], rule]));
  return { html: await answer.text(), scripts: policy.get("script-src")!, answers: policy.get("connect-src")!, status: answer.status };
}

describe("the tag and the hole in the policy", () => {
  test.each([["/", 200], ["/games?q=ash", 200], ["/no-such-page", 404], ["/game/999999-none", 404]])("are on %s of the real site", async (path, status) => {
    const page = await pageAt(REAL, path);
    expect(page.status).toBe(status);
    expect(page.html.split("</head>")[0]!.split(TAG)).toHaveLength(2);
    expect(page.scripts).toMatch(/^script-src 'self' 'nonce-[^']+' https:\/\/a\.alperortac\.com\/api\/script\.js$/);
    expect(page.answers).toBe(`connect-src 'self' ${API}`.replace("'self'", page.answers.includes("ws:") ? "'self' ws:" : "'self'"));
  });

  test.each(["", "https://goodplay.example", "https://goodplay.gg.example", "https://www.goodplay.gg"])("are nowhere at '%s'", async (home) => {
    for (const path of ["/", "/no-such-page", "/privacy"]) {
      const page = await pageAt(home, path);
      expect(page.html + page.scripts + page.answers).not.toMatch(/alperortac\.com|rybbit/i);
    }
  });

  test("the page about privacy says it", async () => {
    const html = (await pageAt(REAL, "/privacy")).html;
    expect(html).toContain("How we count visits");
    expect(html).toContain("internal account number");
    expect(html).toContain("Private list links and sign-in links are cut off");
    expect(html).toContain("What you search for, filter by or wish for is part of that.");
    expect(html).toContain("What you think of a game is never in it.");
    expect(html).toContain("on later days too");
    expect(html).toContain("doesn’t delete these visits");
  });
});

/** Runs what the page has before the tag, in a made-up browser, and gives what then leaves it. */
async function browserOn(path: string, { publicList }: { publicList?: string } = {}) {
  const { html } = await pageAt(REAL, path.startsWith("/de/") || path.startsWith("/shared-list/") || path.startsWith("/sign-in/") ? "/" : path);
  const guard = /<script[^>]*>([^<]*(?:<(?!\/script>)[^<]*)*)<\/script>$/.exec(html.split(TAG)[0]!)![1]!;
  const sent: { to: string; body: Record<string, unknown> | null }[] = [];
  const stored: string[] = [];
  const url = new URL(path, REAL);
  class Storage {
    setItem(name: string) { stored.push(name); }
  }
  const document = {
    title: /<title>([^<]*)/.exec(html)?.[1] ?? "GoodPlay",
    querySelector: (selector: string) => (selector === "[data-public-list]" && publicList ? { getAttribute: () => publicList } : null),
  };
  const win: {
    fetch: (to: string, how?: { body?: string }) => Promise<unknown>;
    goodplayAccount?: string;
    rybbit?: {
      event: (name: string, props?: Record<string, unknown>) => void;
      identify: (userId: string) => void;
      clearUserId: () => void;
    };
  } = {
    fetch: (to: string, how?: { body?: string }) => {
      sent.push({ to, body: how?.body ? (JSON.parse(how.body) as Record<string, unknown>) : null });
      return Promise.resolve();
    },
  };
  runInNewContext(guard, { window: win, document, location: url, Storage, Request, Response, URLSearchParams });
  const says = (type: string, more = {}) =>
    win.fetch(`${API}track`, {
      body: JSON.stringify({
        type, site_id: "9b7d5d8ba833", hostname: url.hostname, pathname: url.pathname, querystring: url.search, page_title: document.title, referrer: `${REAL}/feel/cozy`,
        language: "en", screenWidth: 1280, screenHeight: 800, _bs: 0, _bsm: 0, ...more,
      }),
    });
  win.rybbit = {
    event: (name, props) => {
      void says("custom_event", { event_name: name, properties: props ? JSON.stringify(props) : undefined });
    },
    identify: (userId) => {
      void win.fetch(`${API}identify`, { body: JSON.stringify({ site_id: "9b7d5d8ba833", user_id: userId, traits: { email: "never@example.com", name: "Never" } }) });
    },
    clearUserId: () => {
      delete win.goodplayAccount;
    },
  };
  return { sent, stored, says, window: win, url, document, storage: new Storage() };
}

describe("what leaves the browser", () => {
  test("keeps full paths and safe search/filter queries in both languages", async () => {
    const en = await browserOn("/feel/scary/story-rich?utm_source=mail&ref=friend");
    await en.says("pageview");
    expect(en.sent[0]!.body).toMatchObject({
      type: "pageview", pathname: "/feel/scary/story-rich", querystring: "?utm_source=mail&ref=friend", referrer: `${REAL}/feel/cozy`,
    });

    const de = await browserOn("/de/feel/scary/story-rich");
    await de.says("pageview", { referrer: `${REAL}/de/games?q=ashfall` });
    expect(de.sent[0]!.body).toMatchObject({
      type: "pageview", pathname: "/de/feel/scary/story-rich", referrer: `${REAL}/de/games`,
    });

    const search = await browserOn("/games?q=silksong&side=critics");
    await search.says("pageview");
    expect(search.sent[0]!.body).toMatchObject({
      type: "pageview", pathname: "/games", querystring: "?q=silksong&side=critics",
    });
  });

  test("cuts off private list links, sign-in links, OAuth codes and passwords", async () => {
    const privateList = await browserOn("/shared-list/secret-private-token");
    privateList.document.title = "My secret draft";
    await privateList.says("pageview", { referrer: `${REAL}/shared-list/other-secret-token` });
    expect(privateList.sent[0]!.body).toMatchObject({
      pathname: "/shared-list", querystring: "", page_title: "GoodPlay", referrer: `${REAL}/shared-list`,
    });
    expect(JSON.stringify(privateList.sent)).not.toContain("secret-private-token");
    expect(JSON.stringify(privateList.sent)).not.toContain("other-secret-token");
    expect(JSON.stringify(privateList.sent)).not.toContain("My secret draft");

    const publicList = await browserOn("/shared-list/public-abc", { publicList: "public-abc" });
    publicList.document.title = "Best indie games";
    await publicList.says("pageview");
    expect(publicList.sent[0]!.body).toMatchObject({
      pathname: "/shared-list/public-abc", page_title: "Best indie games",
    });

    // Right after a link the public list before it can still be on the page.
    const after = await browserOn("/de/shared-list/secret-private-token", { publicList: "public-abc" });
    await after.says("pageview");
    expect(after.sent[0]!.body).toMatchObject({ pathname: "/de/shared-list", page_title: "GoodPlay" });

    const written = await browserOn("/shared%2Dlist/secret-private-token");
    await written.says("pageview");
    expect(written.sent[0]!.body).toMatchObject({ pathname: "/shared-list" });

    const callback = await browserOn("/sign-in/callback/google?code=secret-code&state=secret-state");
    await callback.says("pageview");
    expect(callback.sent[0]!.body).toMatchObject({ pathname: "/sign-in/callback", querystring: "" });

    const mailLink = await browserOn("/sign-in/mail#secret-mail-token");
    await mailLink.says("pageview", { referrer: `${REAL}/sign-in?to=/account` });
    expect(mailLink.sent[0]!.body).toMatchObject({ pathname: "/sign-in/mail", querystring: "", page_title: "GoodPlay", referrer: `${REAL}/sign-in` });
    expect(JSON.stringify(mailLink.sent)).not.toContain("secret-mail-token");

    const trip = await browserOn("/lists?share=secret-trip-id");
    await trip.says("pageview");
    expect(trip.sent[0]!.body).toMatchObject({ pathname: "/lists", querystring: "" });
  });

  test("leaves out a mail address that somebody typed into the search", async () => {
    const { says, sent, document } = await browserOn("/games?q=person%40example.com&sort=new");
    document.title = "Games with “person@example.com”";
    await says("pageview");
    await says("custom_event", { event_name: "search_used", properties: JSON.stringify({ place: "games", query: "person@example.com", results: 0 }) });
    expect(sent[0]!.body).toMatchObject({ querystring: "?sort=new", page_title: "GoodPlay" });
    expect(sent[1]!.body).toMatchObject({ properties: JSON.stringify({ place: "games", results: 0 }) });
    expect(JSON.stringify(sent)).not.toMatch(/person/);
  });

  test("an event from before Rybbit's script waits for it, and a search counts once", async () => {
    const { sent, window: win } = await browserOn("/games");
    const { rybbit } = win;
    delete win.rybbit;
    const loaded: (() => void)[] = [];
    vi.stubGlobal("window", win);
    vi.stubGlobal("document", { querySelector: () => ({ addEventListener: (_: string, then: () => void) => loaded.push(then) }) });
    noteEvent("for_you_opened", { view: "start" });
    expect(sent).toEqual([]);
    win.rybbit = rybbit!;
    for (const then of loaded) then();
    expect(sent.map(({ body }) => body!.event_name)).toEqual(["for_you_opened"]);

    noteSearch("header", "silksong", 0);
    noteSearch("games", "silksong", 0);
    noteSearch("games", "silksong", 12);
    noteSearch("games", "hades", 2);
    expect(sent.slice(1).map(({ body }) => [body!.event_name, JSON.parse(String(body!.properties))])).toEqual([
      ["search_used", { place: "header", query: "silksong", results: 0 }],
      ["search_zero_results", { text: "silksong", place: "header", language: "en" }],
      ["search_used", { place: "games", query: "hades", results: 2 }],
    ]);

    sent.length = 0;
    noteNothing("charts", "/top-games?genre=puzzle", 0);
    noteNothing("charts", "/top-games?genre=puzzle", 0);
    noteNothing("lists", "hades", 3);
    noteNothing("lists", "", 0);
    expect(sent.map(({ body }) => JSON.parse(String(body!.properties)))).toEqual([{ text: "/top-games?genre=puzzle", place: "charts", language: "en" }]);
  });

  test("sends only the opaque account number, never name, email or password, and keeps Rybbit out of browser storage", async () => {
    const { sent, stored, storage, window: win, says } = await browserOn("/games");
    vi.stubGlobal("window", win);
    noteAccount("acc_12345");
    await says("pageview");
    expect(sent[0]).toEqual({ to: `${API}identify`, body: { site_id: "9b7d5d8ba833", user_id: "acc_12345" } });
    expect(sent[1]!.body).toMatchObject({ type: "pageview", user_id: "acc_12345" });
    expect(JSON.stringify(sent)).not.toMatch(/never@example\.com|Never/);

    // Rejects anything that looks like an email address.
    noteAccount("person@example.com");
    await win.fetch(`${API}identify`, { body: JSON.stringify({ site_id: "9b7d5d8ba833", user_id: "person@example.com" }) });
    expect(sent).toHaveLength(2);

    // Keeps browser storage free of rybbit-* keys.
    for (const name of ["rybbit-visitor-id", "rybbit-user-id", "goodplay.taste"]) storage.setItem(name);
    expect(stored).toEqual(["goodplay.taste"]);
  });

  test("allows Rybbit Web Vitals (performance) with numeric metrics only, and blocks replay, flags and other unlisted types", async () => {
    const { says, sent, window: win } = await browserOn("/games");
    await says("performance", { lcp: 1420, cls: 0.02, inp: 85, fcp: 610, ttfb: 120, secret: "never", bad: "NaN" });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatchObject({ type: "performance", pathname: "/games", lcp: 1420, cls: 0.02, inp: 85, fcp: 610, ttfb: 120 });
    expect(sent[0]!.body!.secret).toBeUndefined();
    expect(sent[0]!.body!.bad).toBeUndefined();

    sent.length = 0;
    for (const type of ["error", "copy", "button_click", "form_submit", "input_change"]) await says(type);
    for (const path of ["session-replay/record/9b7d5d8ba833", "site/9b7d5d8ba833/feature-flags/evaluate"]) await win.fetch(API + path, { body: '"secret"' });
    expect(sent).toEqual([]);
  });

  test("never waits or throws when Rybbit is blocked or broken", () => {
    vi.stubGlobal("window", { rybbit: { event: () => { throw new Error("blocked"); }, identify: () => { throw new Error("blocked"); }, clearUserId: () => { throw new Error("blocked"); } } });
    expect(() => noteEvent("atlas_opened", { from: "dive" })).not.toThrow();
    expect(() => noteAccount("acc_99")).not.toThrow();
    expect(() => noteAccount(null)).not.toThrow();

    vi.stubGlobal("window", {});
    expect(() => noteEvent("video_played", { kind: "gameplay" })).not.toThrow();
    expect(sourceOf("/de/games", "?q=hades")).toBe("search");
    expect(sourceOf("/de/feel/cozy")).toBe("feel");
    expect(sourceOf("/top-games", "?q=hades")).toBe("search");
    expect(sourceOf("/games")).toBe("games");
  });

  test("made-up visits send every event in EVENTS with its exact payload", async () => {
    const { sent, window: win } = await browserOn("/games");
    vi.stubGlobal("window", win);
    noteAccount("acc_42");
    sent.length = 0;

    const samples: { [K in EventName]: EventProps[K] } = {
      game_opened: { from: "home", game_id: 1 },
      rating_saved: { kind: "opinion" },
      for_you_opened: { view: "games" },
      list_created: { source: "new" },
      list_published: { games: 5 },
      atlas_opened: { from: "dive" },
      video_played: { kind: "gameplay" },
      shop_link_pressed: { shop: "Steam" },
      search_used: { place: "header", query: "ashfall", results: 3 },
      search_zero_results: { text: "silksong", place: "header", language: "en" },
      search_result_opened: { via: "dropdown", game_id: 1 },
      language_switched: { from: "en", to: "de" },
      signed_in: { way: "steam" },
    };

    for (const [name, props] of Object.entries(samples) as [EventName, EventProps[EventName]][]) {
      noteEvent(name, props as never);
    }

    expect(Object.keys(samples).toSorted()).toEqual(Object.keys(EVENTS).toSorted());
    expect(sent).toHaveLength(Object.keys(EVENTS).length);
    for (const [index, [name, props]] of (Object.entries(samples) as [EventName, EventProps[EventName]][]).entries()) {
      expect(sent[index]).toEqual({
        to: `${API}track`,
        body: expect.objectContaining({
          type: "custom_event",
          site_id: "9b7d5d8ba833",
          event_name: name,
          user_id: "acc_42",
          properties: JSON.stringify(props),
        }),
      });
    }
  });
});
