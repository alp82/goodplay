import { beforeAll, describe, expect, test } from "vitest";
import { kilobytes, readBudget } from "../verify/weight.ts";
import { FORGOTTEN, PAGES } from "./pages.ts";
import { madeUpDatabase } from "./support/database.ts";
import { describeCatalog } from "./support/described.ts";
import { OWNER } from "./support/owner.ts";
import { openSite } from "./support/pages.ts";

// The pages with a planet are read in test/planet-pages.test.ts. Nobody is signed in here, and what is about somebody only comes with a browser. So the server says the same to everybody.
const addresses = [...new Set(Object.values(PAGES).flat().filter(({ planet }) => !planet).map(({ address }) => address))];
// Without an owner there is no page about privacy.
Object.assign(process.env, OWNER);

const sql = await madeUpDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  await describeCatalog(sql);
  open = await openSite(sql);
}, 60_000);

const htmlOf = async (path: string) => {
  const response = await open(path);
  const to = response.headers.get("location");
  return (to ? await open(to) : response).text();
};

test("every page of app/routes.ts is looked at here", () => {
  expect(FORGOTTEN.size, [...FORGOTTEN.values()].join("\n")).toBe(0);
});

test("the page about privacy names the computer that the browser keeps, and all that the server hears of it", async () => {
  const text = (await htmlOf("/privacy")).replace(/<[^>]*>/g, "").replace(/\s+/g, " ");
  const without = text.slice(text.indexOf("Without an account"), text.indexOf("From Steam"));
  expect(without).toMatch(/computer.*stays in your browser.*until you press “Forget computer”/);
  expect(without).toMatch(/three numbers for your graphics card.*processor.*memory/);
});

describe.each(addresses)("%s", (path) => {
  test("credits IGDB with a link that counts, and says that the data is made up", async () => {
    const html = await htmlOf(path);
    const credits = html.match(/<a [^>]*href="https:\/\/(www\.igdb\.com|store\.steampowered\.com)\/[^>]*>/g) ?? [];
    expect(credits.some((link) => link.includes('href="https://www.igdb.com/"')), "Every page credits IGDB with a link").toBe(true);
    expect(credits.filter((link) => link.includes("nofollow")), "Links to IGDB and Steam stay without nofollow").toEqual([]);
    expect(html).toContain("None of these games or scores are real");
  });

  test("says beside each score that it is made up", async () => {
    const html = (await htmlOf(path)).replace(/<figure class="about-ring">.*?<\/figure>/gs, "");
    const scores = html.split('class="score-value').slice(1);
    const bare = scores.filter((after) => !after.slice(0, 700).split('class="score ')[0]!.includes('class="made-up"'));
    expect(bare.map((after) => after.replace(/<[^>]*>/g, " ").slice(0, 60)), "Show it with <Score>, or put <MadeUp /> beside it").toEqual([]);
  });

  test("never sends the rank, neither in the page nor with it", async () => {
    const data = await open(path.replace(/^\/(?=$|\?)/, "/_root").replace(/(?=\?|$)/, ".data"));
    expect(data.headers.get("content-type")).toContain("text/x-script");
    for (const answer of [await data.text(), await htmlOf(path)]) expect(answer, "`rank` is for sorting only: send `combined`").not.toMatch(/\\?"(?:score_?)?rank\\?"/i);
  });

  test("runs only scripts that carry the word of its policy, so nobody can smuggle one in", async () => {
    const response = await open(path);
    const to = response.headers.get("location");
    const page = to ? await open(to) : response;
    const policy = Object.fromEntries((page.headers.get("content-security-policy") ?? "").split("; ").map((rule) => [rule.split(" ")[0], rule]));
    const word = /'nonce-([\w+/=]{22,})'/.exec(policy["script-src"] ?? "")?.[1];
    expect(word, "app/entry.server.tsx sends the policy").toBeDefined();
    expect(policy["script-src"]).not.toMatch(/unsafe|\*|https?:/);
    expect(policy["default-src"]).toBe("default-src 'none'");
    const html = await page.text();
    const bare = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)].map(([tag]) => tag).filter((tag) => !tag.includes(`nonce="${word}"`));
    expect(bare, "Give it nonce={use(Nonce)} from app/policy.ts").toEqual([]);
    expect(html.match(/<[a-z][^>]* on[a-z]+=/g) ?? [], "Listen in the component. No browser runs what stands in an attribute").toEqual([]);
    expect((await open(to ?? path)).headers.get("content-security-policy"), "Every page has a word of its own").not.toContain(word);
  });

  test("gets everything that it shows from our own server, so nobody else learns who looks at what", async () => {
    const response = await open(path);
    const to = response.headers.get("location");
    const page = to ? await open(to) : response;
    expect(page.headers.get("content-security-policy")).toContain("; img-src 'self' data:; ");
    const html = (await page.text()).replace(/<(a|script)\b[^>]*>/g, (tag) => (tag.startsWith("<a") ? "" : tag));
    const shown = [...html.matchAll(/\b(?:src|srcset|poster|href|content)="([^"]*)"|url\(([^)]*)\)/gi)].map((match) => match[1] ?? match[2]!);
    expect(shown.length).toBeGreaterThan(3);
    expect(shown.filter((address) => /(^|[\s,('"])(https?:)?\/\//.test(address)), "Pictures are at pictureAddress() of core/pictures/address.ts").toEqual([]);
  });

  test("keeps to its weight", async () => {
    const most = readBudget().answers[path];
    // The word for the scripts is a new one with every answer, and some pack better than others: near its limit a page would fail by chance.
    const html = await htmlOf(path);
    const word = /nonce="([\w+/=]{22,})"/.exec(html)?.[1];
    const size = kilobytes(word ? html.replaceAll(word, "one") : html);
    expect(most, `Write ${Math.ceil(size * 1.05)} for ${path} into verify/budget.json, below answers`).toBeDefined();
    expect(size, "Send less, or see docs/verify.md about the budget").toBeLessThanOrEqual(most!);
  });
});
