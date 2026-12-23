import { beforeAll, describe, expect, test } from "vitest";
import { kilobytes, readBudget } from "../verify/weight.ts";
import { FORGOTTEN, PAGES } from "./pages.ts";
import { madeUpDatabase } from "./support/database.ts";
import { describeCatalog } from "./support/described.ts";
import { openSite } from "./support/pages.ts";

// Nobody is signed in here, and what is about somebody only comes with a browser. So the server says the same to everybody.
const addresses = [...new Set(Object.values(PAGES).flat().map(({ address }) => address))];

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
  expect([...FORGOTTEN.values()]).toEqual([]);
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

  test("keeps to its weight", async () => {
    const most = readBudget().answers[path];
    const size = kilobytes(await htmlOf(path));
    expect(most, `Write ${Math.ceil(size * 1.05)} for ${path} into verify/budget.json, below answers`).toBeDefined();
    expect(size, "Send less, or see docs/verify.md about the budget").toBeLessThanOrEqual(most!);
  });
});
