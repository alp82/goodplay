import { beforeAll, describe, expect, test } from "vitest";
import { readMix } from "../app/feel/query.ts";
import { normalizeName, sortName } from "../core/catalog/names.ts";
import { readCatalogQuery, writeCatalogQuery } from "../core/catalog/query.ts";
import { forReader } from "../core/catalog/reader.ts";
import { readScores } from "../core/critics/scores.ts";
import { findAmong } from "../core/feel/index.ts";
import { meaningOf } from "../core/similarity/vocabulary.ts";
import { readReviews } from "../core/wikipedia/reviews.ts";
import { plainText } from "../core/wikipedia/markup.ts";
import { madeUpDatabase } from "./support/database.ts";
import { ODD_WORDS } from "./support/odd-words.ts";
import { openSite } from "./support/pages.ts";

describe.each(ODD_WORDS)("the word %s", (word) => {
  test("is a word like any other in a name", () => {
    const plain = word.replaceAll("_", "").toLowerCase();
    expect(normalizeName(`Bridge ${word} II`)).toBe(`bridge ${plain} 2`);
    expect(sortName(`The ${word}`)).toBe(plain);
    expect(meaningOf("keyword", word)).toBeNull();
  });

  test("is no score, no magazine and no template", () => {
    expect(readScores(word)).toEqual([]);
    expect(readScores(`PSP: ${word}, B+`)).toEqual([{ value: 86, amount: "B+", scale: "" }]);
    expect(plainText(`8/10{{${word}|a|b}}&${word};`)).toBe(`8/10&${word};`);
    expect(readReviews(`{{Video game reviews|${word}=8/10|${word}_PS4=8/10|IGN_${word}=7/10|rev1=${word}|rev1Score=9/10}}`)).toEqual([
      { reviewer: "IGN", score: "7/10", url: null }, { reviewer: word, score: "9/10", url: null },
    ]);
  });

  test("chooses nothing in an address, a header or a sentence", () => {
    const names = ["play", "genre", "theme", "platform", "sort", "side", "from", "to", "score", "perhaps", "page"];
    const { genre, theme, platform, ...rest } = readCatalogQuery(new URLSearchParams(names.map((name) => [name, word])));
    // Those three are looked up in the catalog, where nothing has that name.
    expect([genre, theme, platform]).toEqual([word, word, word]);
    expect(writeCatalogQuery({ genre: null, theme: null, platform: null, ...rest }).toString()).toBe("");
    expect(readMix(new URLSearchParams([[word, "feel.calm"], ["more", word]])).wishes).toEqual([]);
    expect(forReader({ languages: [], ratings: [] }, word)).toEqual({ language: null, rating: null });
    expect(findAmong(word)).toMatchObject({ platform: null, from: null, to: null });
  });
});

describe("the site", () => {
  let request: Awaited<ReturnType<typeof openSite>>;
  beforeAll(async () => {
    request = await openSite(await madeUpDatabase());
  }, 60_000);

  test.each(ODD_WORDS)("shows a page for %s, wherever it stands", async (word) => {
    const [text, key] = [encodeURIComponent(word), word.toLowerCase().replace(/^_+/, "")];
    const paths = [
      `/games?q=${text}`, `/top-games?q=${text}`, `/top-games?words=${text}&${text}=feel.calm&more=${text}&sort=${text}&genre=${text}`, `/games?platform=${text}&genre=${text}&theme=${text}&play=${text}&sort=${text}&side=${text}&score=${text}`,
      `/feel?${text}=feel.calm&more=${text}&like=${text}&platform=${text}&play=${text}`, `/feel?more=weather.storm&never=feel.${key}`,
      `/games/named?q=${text}`, `/feel/suggest?q=${text}`, `/feel/suggest?q=${encodeURIComponent(`like ${word}, but more ${word} and no ${word}`)}`, `/for-you?show=${text}&kind=${text}`,
    ];
    for (const path of paths) {
      const first = await request(path);
      // Where nothing of it makes sense, a search is the start page.
      const response = first.status === 301 ? await request(first.headers.get("location")!) : first;
      expect([path, response.status]).toEqual([path, 200]);
      expect(await response.text()).not.toMatch(/native code|\[object /);
    }
  });

  test.each(ODD_WORDS)("answers to a taste with %s in it", async (word) => {
    const body = `{"form":{"goodplay":"taste","version":1,"games":[],"traits":{"${word}":"for","feel.${word.toLowerCase()}":"for"}}}`;
    const ask = (what: string) => request(`/taste/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body });
    expect((await ask("games")).status).toBe(200);
    expect((await ask(encodeURIComponent(word))).status).toBe(404);
  });
});
