import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { pathIn } from "../core/language.ts";
import { madeUpDatabase } from "./support/database.ts";
import { OWNER } from "./support/owner.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();
const HOME = "https://goodplay.example";
let open: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  const folder = await mkdtemp(join(tmpdir(), "shared-links-"));
  process.env.GOODPLAY_SHARE = folder;
  afterAll(() => rm(folder, { force: true, recursive: true }));
  open = await openSite(sql);
}, 60_000);
afterEach(() => vi.unstubAllEnvs());

/** As on a public site. */
async function headOf(path: string) {
  vi.stubEnv("GOODPLAY_SECRET", "x".repeat(32));
  vi.stubEnv("GOODPLAY_URL", HOME);
  const html = await (await open(path)).text();
  const find = (pattern: RegExp) => pattern.exec(html)?.[1] ?? null;
  return {
    html,
    canonical: find(/<link rel="canonical" href="([^"]*)"/),
    robots: find(/<meta name="robots" content="([^"]*)"/),
    description: find(/<meta name="description" content="([^"]*)"/),
    picture: find(/<meta property="og:image" content="([^"]*)"/),
    title: find(/<title>([^<]*)<\/title>/),
    shared: find(/<meta property="og:title" content="([^"]*)"/),
  };
}
const pathOf = async (hasScore: boolean) => {
  const [game] = await sql<{ id: number; slug: string }[]>`select game_id as id, slug from catalog where (critics is not null or players is not null) = ${hasScore} and not erotic order by popularity desc limit 1`;
  return `/game/${game!.id}-${game!.slug}`;
};

describe("a page that somebody may look for", () => {
  test.each([
    ["/", "/"], ["/?side=players", "/"], ["/games", "/games"], ["/games?side=critics", "/games"],
    ["/top-games", "/top-games"], ["/top-games?side=players", "/top-games"], ["/top-games?genre=adventure", "/top-games?genre=adventure"], ["/top-games?play=two-online&side=players", "/top-games?play=two-online"],
    // The same list, on the planet and in "Top games".
    ["/games?genre=adventure", "/top-games?genre=adventure"], ["/games?play=two-online&side=players", "/top-games?play=two-online"], ["/for-you", "/for-you"], ["/about", "/about"],
  ])("%s is known as %s", async (path, known) => {
    const head = await headOf(path);
    expect(head).toMatchObject({ canonical: HOME + known, robots: null });
    expect(head.description?.length).toBeGreaterThan(40);
  });

  test("a game with a score has one address, whoever's scores are shown", async () => {
    const path = await pathOf(true);
    expect(await headOf(`${path}?side=critics`)).toMatchObject({ canonical: HOME + path, robots: null });
  });

  test("a shared game shows our composition, never the individual cover", async () => {
    const { html, title, shared, picture } = await headOf(await pathOf(true));
    expect(title).toBe(`${shared} - GoodPlay`);
    expect(picture).toMatch(/^https:\/\/goodplay\.example\/share\/game\/\d+\/[0-9a-f]{16}\.jpg$/);
    expect(html.match(/<meta [^>]*(?:og|twitter):[^>]*igdb[^>]*>/g)).toBeNull();
  });

  test("a made-up score isn't passed on, because nothing there says that it is made up", async () => {
    expect((await headOf(await pathOf(true))).description).not.toMatch(/of 100/);
  });
});

test.each([
  "/games?q=ash", "/games?genre=adventure&platform=win", "/games?genre=no-such-genre", "/games?score=80", "/games?play=two-online&genre=adventure",
  "/top-games?q=ash", "/top-games?page=2", "/top-games?genre=adventure&platform=win", "/top-games?sort=newest", "/top-games?genre=no-such-genre", "/top-games?score=80", "/top-games?play=two-online&perhaps=1", "/top-games?words=farming+calm",
  "/feel?more=weather.storm", "/sign-in", "/sign-up", "/sign-in/mail",
])("%s is one of endless ones, or nobody's business, and stays out", async (path) => {
  expect(await headOf(path)).toMatchObject({ canonical: null, robots: "noindex" });
});

test("a game without any score stays out, and still has its page", async () => {
  expect(await headOf(await pathOf(false))).toMatchObject({ canonical: null, robots: "noindex" });
});

async function locations(path: string, root: string) {
  const answer = await open(path);
  expect(answer.headers.get("content-type")).toContain("application/xml");
  const xml = await answer.text();
  expect(xml.startsWith(`<?xml version="1.0" encoding="UTF-8"?>\n<${root} `)).toBe(true);
  expect(Buffer.byteLength(xml)).toBeLessThanOrEqual(52_428_800);
  const paths = [...xml.matchAll(/<loc>https:\/\/goodplay\.example([^<]*)<\/loc>/g)].map((match) => match[1]!.replaceAll("&amp;", "&"));
  expect(paths.length).toBeGreaterThan(0);
  expect(paths.length).toBeLessThanOrEqual(50_000);
  return paths;
}

async function sitemap() {
  const files = await locations("/sitemap.xml", "sitemapindex");
  const pages = await Promise.all(files.map((file) => locations(file, "urlset")));
  return { files, paths: pages.flat() };
}

test("a full catalog and thousands of discovery pages fit without losing a link", async () => {
  const { sitemaps } = await import("../app/sitemaps.server.ts");
  const pages = Array.from({ length: 1_556 }, (_, i) => `/feel/word-${i}`);
  const games = Array.from({ length: 50_001 }, (_, i) => `/game/${i}-title`);
  const files = sitemaps(HOME, pages, games);
  const found: string[] = [];
  for (const [path, xml] of files) {
    if (path === "/sitemap.xml") continue;
    expect(files.get("/sitemap.xml")).toContain(`<loc>${HOME}${path}</loc>`);
    const links = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)];
    expect(links.length).toBeLessThanOrEqual(50_000);
    expect(Buffer.byteLength(xml)).toBeLessThanOrEqual(52_428_800);
    for (const [, url] of links) found.push(url!);
  }
  expect(found).toEqual([...pages, ...games].map((path) => HOME + path));
});

test("the sitemap names the lists and the games with a score in both languages, and none of the others", async () => {
  vi.stubEnv("GOODPLAY_URL", HOME);
  // A list is named once it fills a page.
  await sql`update catalog set plays = '{two-online}' where not erotic`;
  const { paths } = await sitemap();
  expect(new Set(paths).size).toBe(paths.length);
  expect((await open("/sitemaps/missing.xml")).status).toBe(404);
  const scored = await sql<{ id: number; slug: string }[]>`select game_id as id, slug from catalog where (critics is not null or players is not null) and not erotic`;
  const english = paths.filter((path) => !/^\/de(?:$|[/?])/.test(path));
  expect(english.filter((path) => path.startsWith("/game/")).toSorted()).toEqual(scored.map(({ id, slug }) => `/game/${id}-${slug}`).toSorted());
  expect(paths.toSorted()).toEqual([...english, ...english.map((path) => pathIn("de", path))].toSorted());
  expect(paths).toEqual(expect.arrayContaining(["/games", "/top-games", "/top-games?play=two-online"]));
  // The made-up fingerprints have no riddles, and nobody has said who the owner is.
  for (const path of ["/which-game", "/privacy", "/de/privacy"]) expect(paths).not.toContain(path);
  expect(paths.filter((path) => /[?&](?:q|side|page)=|&/.test(path))).toEqual([]);
});

test("programs are kept from what is endless or private, and led to the sitemap", async () => {
  vi.stubEnv("GOODPLAY_URL", HOME);
  const text = await (await open("/robots.txt")).text();
  for (const line of ["User-agent: *", "Disallow: /taste/", "Disallow: /feel?", "Disallow: /account", "Disallow: /pictures/", "Allow: /share/", "Disallow: /de/taste/", "Disallow: /de/account", "Allow: /de/share/", `Sitemap: ${HOME}/sitemap.xml`]) expect(text.split("\n")).toContain(line);
});

test("of the words by feel programs may ask for each and for its group, and never for what is mixed or searched", async () => {
  vi.stubEnv("GOODPLAY_URL", HOME);
  const rules = [...(await (await open("/robots.txt")).text()).matchAll(/^(Allow|Disallow): (.+)$/gm)].map(([, what, rule]) => ({
    isAllowed: what === "Allow", long: rule!.length,
    fits: new RegExp(`^${rule!.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replaceAll("*", ".*")}`),
  }));
  // The longest rule counts, as in RFC 9309.
  const may = (path: string) => rules.filter(({ fits }) => fits.test(path)).toSorted((one, other) => other.long - one.long || Number(other.isAllowed) - Number(one.isAllowed))[0]?.isAllowed ?? true;
  const { files, paths } = await sitemap();
  expect(files.filter((file) => !may(file))).toEqual([]);
  expect(paths.filter((path) => !may(path)), "The sitemap names only what programs may ask for").toEqual([]);
  expect(["/feel", "/feel/farming", "/feel/words/feelings", "/top-games", "/top-games?genre=puzzle", "/de", "/de/feel/farming"].filter((path) => !may(path))).toEqual([]);
  expect([
    "/feel/farming/fishing", "/feel/farming/fishing/cooking", "/feel/suggest?q=a", "/feel/suggest", "/feel/games?at=1", "/feel/games", "/feel?more=make.farming",
    "/feel/farming?side=critics", "/feel/farming?page=2", "/feel/farming.data", "/feel/words/feelings?page=2", "/feel/words/feelings.data",
    "/top-games?words=farming", "/top-games?genre=puzzle&platform=win", "/top-games?more=make.farming", "/top-games/words",
    "/de/feel/farming/fishing", "/de/feel?more=make.farming", "/de/games?q=a", "/de/account", "/de/feel/farming.data",
  ].filter(may)).toEqual([]);
});

test("a site that isn't public asks everybody to stay away", async () => {
  expect(await (await open("/robots.txt")).text()).toBe("User-agent: *\nDisallow: /\n");
  expect((await open("/sitemap.xml")).status).toBe(404);
  expect((await open("/sitemaps/pages-1.xml")).status).toBe(404);
  expect(await (await open("/")).text()).not.toMatch(/rel="canonical"|og:image/);
});

describe("the page about privacy", () => {
  test("is there once everything about the owner is, and every page leads to it", async () => {
    for (const [name, value] of Object.entries(OWNER)) vi.stubEnv(name, value);
    const [page, about] = await Promise.all([headOf("/privacy"), headOf("/about")]);
    for (const said of ["Anna Example", "12345 Some Town", "mailto:anna@goodplay.example", "Some Servers, Germany", "Some Mails, France"]) expect(page.html).toContain(said);
    expect(page).toMatchObject({ canonical: `${HOME}/privacy`, title: "Contact and privacy - GoodPlay" });
    expect(about.html).toContain('<a href="/privacy"');
    // Whoever keeps backups on their own server gives them to nobody.
    expect(page.html).not.toContain("backups, in a place");
    vi.stubEnv("GOODPLAY_BACKUPS_AT", "Some Storage, Finland");
    expect((await headOf("/privacy")).html).toContain("Backups can contain app permissions and undo history");
    expect((await headOf("/privacy")).html).toContain("Some Storage, Finland: keeps our backups");
    expect(page.html, "Pictures come from us, so nobody in the USA learns who looks at them").not.toContain("Twitch");
  });

  test("says nothing about mails where none can be sent, and then needs no company for them", async () => {
    for (const [name, value] of Object.entries(OWNER)) vi.stubEnv(name, value);
    const aboutMails = /Links that we sent you|sends our mails/g;
    expect((await headOf("/privacy")).html.match(aboutMails)).toHaveLength(2);
    vi.stubEnv("SMTP_URL", "");
    for (const company of ["", "Some Mails, France"]) {
      vi.stubEnv("GOODPLAY_MAILED_BY", company);
      const { html } = await headOf("/privacy");
      expect(html).toContain("Some Servers, Germany");
      expect(html).not.toMatch(aboutMails);
      expect(html).not.toContain("Some Mails");
    }
  });

  test.each(["nothing", ...Object.keys(OWNER)])("never shows a gap: without %s there is no such page, and nothing leads to it", async (missing) => {
    if (missing !== "nothing") for (const [name, value] of Object.entries(OWNER)) vi.stubEnv(name, name === missing ? "" : value);
    expect((await open("/privacy")).status).toBe(404);
    expect(await (await open("/about")).text()).not.toContain("/privacy");
  });
});

describe("pictures on shared links", () => {
  test.each([
    ["/games", "all"], ["/games?genre=adventure", "all"], ["/for-you", "you"], ["/for-you?q=private", "you"],
    ["/feel/adrenaline", "word/adrenaline"], ["/feel/calm/farming", "word/calm/farming"],
    ["/feel/words/feelings", "group/feelings"], ["/feel/twists", "word/twists"],
    ["/top-games", "top"], ["/top-games?from=2025&to=2025", "year/2025"], ["/top-games?words=calm", "top/calm"],
    ["/top-games?words=calm+twists", "top/twists"], ["/top-games?genre=adventure", "top"],
    ["/", ""], ["/sign-in", ""], ["/about", ""], ["/missing", ""], ["/game/999999999", ""],
  ])("%s", async (path, key) => {
    const { html, picture } = await headOf(path);
    expect(html.match(/property="og:image"/g)).toHaveLength(1);
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toMatch(/property="og:image:alt" content="GoodPlay[^"]+"/);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(picture).toMatch(key ? new RegExp(`^${HOME}/share/${key}/[0-9a-f]{16}\\.jpg$`) : /share.*\.png$/);
  });

  test("a change of cover changes the address immediately", async () => {
    const path = await pathOf(true);
    const before = await headOf(path);
    await sql`update catalog set cover_image_id = 'anotherCover' where game_id = ${parseInt(path.slice(6))}`;
    expect((await headOf(path)).picture).not.toBe(before.picture);
  });

  test("the crawler gets a finished JPEG and a veil never asks for any cover", async () => {
    const { picture } = await headOf("/feel/twists");
    const { goodplayPictures, goodplayPlanet } = globalThis as unknown as {
      goodplayPictures: typeof import("../app/pictures.server.ts").pictures;
      goodplayPlanet: typeof import("../app/planet.server.ts").planet;
    };
    const get = vi.spyOn(goodplayPictures, "get");
    const covers = vi.spyOn(goodplayPlanet, "covers");
    try {
      const answer = await open(new URL(picture!).pathname);
      expect(answer.headers.get("content-type")).toBe("image/jpeg");
      const bytes = Buffer.from(await answer.arrayBuffer());
      const sharp = (await import("sharp")).default;
      expect(await sharp(bytes).metadata()).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
      expect(bytes.length).toBeLessThan(200_000);
      expect(get).not.toHaveBeenCalled();
      expect(covers).not.toHaveBeenCalled();
    } finally {
      get.mockRestore();
      covers.mockRestore();
    }
  });
});
