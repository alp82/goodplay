import { runInNewContext } from "node:vm";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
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
afterEach(() => vi.unstubAllEnvs());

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
    expect((await pageAt(REAL, "/privacy")).html).toContain("How we count visits");
  });
});

/** Runs what the page has before the tag, in a made-up browser, and gives what then leaves it. */
async function browserOn(path: string) {
  const { html } = await pageAt(REAL, path);
  const guard = /<script[^>]*>([^<]*(?:<(?!\/script>)[^<]*)*)<\/script>$/.exec(html.split(TAG)[0]!)![1]!;
  const sent: { to: string; body: Record<string, unknown> | null }[] = [];
  const stored: string[] = [];
  const url = new URL(path, REAL);
  class Storage {
    setItem(name: string) { stored.push(name); }
  }
  const document = { title: /<title>([^<]*)/.exec(html)![1]!, documentElement: { dataset: /<html[^>]*data-plain/.test(html) ? { plain: "" } : {} } };
  const window = { fetch: (to: string, how?: { body: string }) => { sent.push({ to, body: how ? JSON.parse(how.body) as Record<string, unknown> : null }); return Promise.resolve(); } };
  runInNewContext(guard, { window, document, location: url, Storage, Request, Response, URLSearchParams });
  const says = (type: string, more = {}) => window.fetch(`${API}track`, { body: JSON.stringify({
    type, site_id: "9b7d5d8ba833", hostname: url.hostname, pathname: url.pathname, querystring: url.search, page_title: document.title, referrer: `${REAL}/feel?words=secret`,
    language: "en", screenWidth: 1, screenHeight: 2, _bs: 0, _bsm: 0, event_name: "", user_id: "secret", ...more }) });
  return { sent, stored, says, window, url, storage: new Storage() };
}

describe("what leaves the browser", () => {
  test.each(["/games?q=secret", "/feel?lots=feel.fear&words=secret", "/feel?lots=feel.fear&q=secret", "/feel?lots=feel.fear&perhaps=secret"])("has no search on %s", async (path) => {
    const { says, sent } = await browserOn(path);
    await says("pageview");
    expect(sent).toEqual([{ to: `${API}track`, body: {
      type: "pageview", site_id: "9b7d5d8ba833", hostname: "goodplay.gg", pathname: path.split("?")[0], querystring: "", page_title: "GoodPlay", referrer: `${REAL}/feel`,
      language: "en", screenWidth: 1, screenHeight: 2, _bs: 0, _bsm: 0 } }]);
  });

  test("keeps where a link stood, and the title of a page without a search", async () => {
    const linked = await browserOn("/games?utm_source=mail&q=secret&ref=friend&reference=secret");
    await linked.says("pageview");
    expect(linked.sent[0]!.body).toMatchObject({ querystring: "?utm_source=mail&ref=friend", page_title: "GoodPlay" });
    const plain = await browserOn("/games");
    await plain.says("pageview");
    expect(plain.sent[0]!.body).toMatchObject({ page_title: "All games - GoodPlay" });
  });

  test("has no word that somebody has opened, in no page and not in where they come from", async () => {
    const { says, sent, url } = await browserOn("/feel/scary/story-rich");
    await says("pageview", { referrer: `${REAL}/feel/scary?words=secret` });
    await says("outbound", { referrer: `${REAL}/feel/scary`, properties: JSON.stringify({ url: "https://www.igdb.com/" }) });
    // Another word is no new visit, like another search.
    url.pathname = "/feel/cozy";
    await says("pageview");
    url.pathname = "/games";
    await says("pageview", { referrer: "https://other.example/feel/a-story" });
    expect(sent.map(({ body }) => [body!.type, body!.pathname, body!.referrer])).toEqual([
      ["pageview", "/feel", `${REAL}/feel`], ["outbound", "/feel", `${REAL}/feel`], ["pageview", "/games", "https://other.example/feel/a-story"]]);
    expect(sent.slice(0, 2).map(({ body }) => body!.page_title)).toEqual(["GoodPlay", "GoodPlay"]);
  });

  test("has none of a German page either", async () => {
    const { says, sent, url } = await browserOn("/");
    url.pathname = "/de/feel/scary/story-rich";
    await says("pageview", { referrer: `${REAL}/de/feel/cozy` });
    expect(sent.map(({ body }) => [body!.pathname, body!.referrer, body!.page_title])).toEqual([["/de/feel", `${REAL}/de/feel`, "GoodPlay"]]);
  });

  test("is one view for each page, however often it is searched there", async () => {
    const { says, sent, url } = await browserOn("/games");
    await says("pageview");
    url.search = "?q=secret";
    await says("pageview");
    url.pathname = "/about";
    await says("pageview");
    url.pathname = "/games";
    await says("pageview");
    expect(sent.map(({ body }) => body!.pathname)).toEqual(["/games", "/about", "/games"]);
  });

  test("of a link that leads away is only its address", async () => {
    const { says, sent } = await browserOn("/games?q=secret");
    await says("outbound", { properties: JSON.stringify({ url: "https://www.igdb.com/games/x?q=secret#secret", text: "secret", target: "_self" }) });
    expect(JSON.stringify(sent)).not.toContain("secret");
    expect(sent[0]!.body!.properties).toBe('{"url":"https://www.igdb.com/games/x"}');
  });

  test("is nothing else, whatever is turned on at the server", async () => {
    const { says, sent, window } = await browserOn("/games?q=secret");
    for (const type of ["custom_event", "error", "copy", "button_click", "form_submit", "input_change", "performance"]) await says(type);
    for (const path of ["identify", "session-replay/record/9b7d5d8ba833", "site/9b7d5d8ba833/feature-flags/evaluate"]) await window.fetch(API + path, { body: '"secret"' });
    expect(sent).toEqual([]);
    await window.fetch("/feel/suggest");
    await window.fetch(`${API}site/tracking-config/9b7d5d8ba833`);
    expect(sent.map(({ to }) => to)).toEqual(["/feel/suggest", `${API}site/tracking-config/9b7d5d8ba833`]);
  });

  test("and nothing of it stays there", async () => {
    const { storage, stored } = await browserOn("/");
    for (const name of ["rybbit-visitor-id", "rybbit-user-id", "goodplay.taste"]) storage.setItem(name);
    expect(stored).toEqual(["goodplay.taste"]);
  });
});
