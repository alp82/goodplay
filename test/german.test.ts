import { beforeAll, describe, expect, test, vi } from "vitest";
import routes from "../app/routes.ts";
import { PAGES } from "./pages.ts";
import { madeUpDatabase } from "./support/database.ts";
import { describeCatalog } from "./support/described.ts";
import { inGerman, mayBeSame } from "./support/german.ts";
import { OWNER } from "./support/owner.ts";
import { openSite } from "./support/pages.ts";

/** The pages with a planet say the same around it, and nobody is signed in here: test/browser/german.spec.ts looks at those. */
const addresses = [...new Set(Object.values(PAGES).flat().filter(({ planet }) => !planet).map(({ address }) => address))];
Object.assign(process.env, OWNER, { GOODPLAY_GERMAN: "on" });

const sql = await madeUpDatabase();
type Open = Awaited<ReturnType<typeof openSite>>;
let english: Open;
let german: Open;
/** Whether a text is one that no language changes, such as the name of a game, a studio or a platform. */
let mayBe: (text: string) => boolean;
beforeAll(async () => {
  await describeCatalog(sql);
  english = await openSite(sql);
  german = await openSite(sql, "de");
  const rows = await sql<{ name: string }[]>`select name from games union select name from terms`;
  mayBe = mayBeSame(new Set(rows.map(({ name }) => name)));
}, 90_000);

const pageOf = async (open: Open, path: string) => {
  const response = await open(path);
  const to = response.headers.get("location");
  return (await (to ? await open(to) : response).text()).replace(/<!-- -->/g, "").replace(/<(script|style)\b.*?<\/\1>/gs, "");
};
const unescaped = (text: string) => text.replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
/** Everything that somebody reads or hears, without what the page itself marks as English. */
const textsOf = (html: string): string[] => {
  const own = html.replace(/<(\w+)(?=[^>]* lang="en")[^>]*>.*?<\/\1>/gs, "");
  const found = [...own.matchAll(/>([^<]+)</g), ...own.matchAll(/ (?:aria-label|title|placeholder|alt|label)="([^"]*)"/g), ...own.matchAll(/<meta (?:name="description"|property="og:(?:title|description|image:alt)") content="([^"]*)"/g)];
  return [...new Set(found.map(([, text]) => unescaped(text!).trim()).filter((text) => /\p{L}{2}/u.test(text)))];
};

describe.each(addresses)("/de%s", (path) => {
  test("has no English sentence", async () => {
    const [before, now] = await Promise.all([pageOf(english, path), pageOf(german, inGerman(path))]);
    expect(now).toContain('<html lang="de"');
    const known = new Set(textsOf(before));
    expect(textsOf(now).filter((text) => known.has(text) && !mayBe(text)), "Give it a German text with both(): docs/recipes/language.md").toEqual([]);
  });

  test("leads only to German pages, and to the same one in English", async () => {
    const html = await pageOf(german, inGerman(path));
    const inside = [...html.matchAll(/<(?:a|form)\b[^>]*? (?:href|action)="(\/[^"]*)"[^>]*>/g)].map(([tag, to]) => ({ tag, to: to! }));
    const other = inside.filter(({ to }) => !/^\/de(?:$|[/?])/.test(to));
    expect(inside.length).toBeGreaterThan(5);
    expect(other.filter(({ tag }) => !tag.includes('hrefLang="en"') && !tag.includes('action="/oauth/answer"')).map(({ to }) => to)).toEqual([]);
    expect(other.some(({ tag }) => tag.includes('hrefLang="en"'))).toBe(true);
  });
});

test("What only programs ask for is there once, at its English address", async () => {
  const paths = routes.filter(({ file }) => file.endsWith(".ts") && /\/(robots|sitemap|mcp|health|ready|picture|planet\S*)\.ts$/.test(file)).map(({ path }) => path!.replace("*", "map").replace(/:\w+\??/g, "now"));
  expect(paths.length).toBeGreaterThan(12);
  expect(await Promise.all(paths.map(async (path) => (await german(`/de/${path}`)).status))).toEqual(paths.map(() => 404));
});

test("Every page names its other language, and nobody else is told of it", async () => {
  vi.stubEnv("GOODPLAY_SECRET", "x".repeat(32));
  vi.stubEnv("GOODPLAY_URL", "https://goodplay.example");
  const headOf = async (open: Open, path: string) => [...(await pageOf(open, path)).matchAll(/<link rel="(canonical|alternate)"(?: hrefLang="([\w-]+)")? href="([^"]*)"/g)].map(([, rel, language, href]) => `${language ?? rel} ${href!.replace("https://goodplay.example", "")}`);
  expect(await headOf(english, "/top-games?genre=adventure")).toEqual(["canonical /top-games?genre=adventure", "en /top-games?genre=adventure", "de /de/top-games?genre=adventure", "x-default /top-games?genre=adventure"]);
  expect(await headOf(german, "/de/top-games?genre=adventure")).toEqual(["canonical /de/top-games?genre=adventure", "en /top-games?genre=adventure", "de /de/top-games?genre=adventure", "x-default /top-games?genre=adventure"]);
  expect((await headOf(german, "/de"))[0]).toBe("canonical /de");
  // One that search engines don't keep has no other either.
  expect(await headOf(german, "/de/games?q=keep")).toEqual([]);
  vi.unstubAllEnvs();
});

/** A browser that somebody has in German. */
const reader = { headers: { "accept-language": "de-DE,de;q=0.9,en;q=0.5" } };
test("The offer comes only to who reads German, on English pages, and nothing says a word while the setting is off", async () => {
  const says = async (open: Open, path: string, init?: RequestInit) => (await (await open(path, init)).text()).match(/class="(?:language-offer|end-languages)"/g)?.length ?? 0;
  expect([await says(english, "/games"), await says(english, "/games", reader), await says(german, "/de/games", reader)]).toEqual([1, 2, 1]);
  vi.stubEnv("GOODPLAY_GERMAN", "");
  const page = await (await english("/games", reader)).text();
  expect(page).not.toMatch(/language-offer|end-languages|hrefLang|Deutsch|"languages"/);
  vi.unstubAllEnvs();
});
