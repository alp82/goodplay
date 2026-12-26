import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { canGuess, findRiddle, isNamed, NO_HELP, type Riddle } from "../app/feel/riddle.server.ts";
import { guess, guessPath, newDeck, readRound, START, turnOver } from "../app/feel/rounds.ts";
import { WORDS } from "../app/feel/words.ts";
import { lookForNew, readFeel } from "../core/feel/memory.ts";
import { madeUpDatabase } from "./support/database.ts";
import { writeFeel } from "./support/feel.ts";
import { openSite } from "./support/pages.ts";
import { anyTraits, REAL_LIST } from "./support/real-list.ts";

const sql = await madeUpDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  const games = await sql<{ igdb: number }[]>`select igdb_id as igdb from games join catalog on game_id = id where release_date < current_date - 400 order by igdb_id limit 60`;
  // Made-up games have no pictures, and a game without one can't be chosen.
  await sql`update catalog set cover_image_id = 'made-up' where cover_image_id is null`;
  await writeFeel(sql, Object.fromEntries(games.map(({ igdb }) => [igdb, { traits: anyTraits(igdb) }])), REAL_LIST);
  await lookForNew(sql);
  open = await openSite(sql);
}, 60_000);

afterEach(() => vi.unstubAllEnvs());

/** All riddles of a deck, one after the other. */
async function wholeDeck(deck: string): Promise<Riddle[]> {
  const riddles = [];
  for (let next = await findRiddle(sql, { deck, number: 1 }); next; next = await findRiddle(sql, { deck, number: next.round.number + 1 })) riddles.push(next.riddle);
  return riddles;
}

describe("a riddle", () => {
  test("has six cards and five games, and at least two cards speak clearly against each wrong one", async () => {
    expect(await canGuess(sql)).toBe(true);
    const { prints } = (await readFeel(sql))!;
    const riddles = await wholeDeck("abc123");
    expect(riddles.length).toBeGreaterThan(10);
    for (const { cards, games, answer } of riddles) {
      expect(new Set(cards.map(({ key }) => key)).size).toBe(6);
      expect(new Set(games.map(({ id }) => id)).size).toBe(5);
      const value = (id: number, key: string) => prints.value(prints.row.get(id)!, prints.column.get(key)!) ?? 0;
      expect(cards.every(({ key }) => value(answer, key) >= 7)).toBe(true);
      for (const { id } of games.filter((game) => game.id !== answer)) expect(cards.filter(({ key }) => value(id, key) <= 2).length).toBeGreaterThanOrEqual(2);
      expect(cards.filter(({ key }) => !WORDS.get(key)!.byDegree).length).toBeLessThanOrEqual(2);
      for (const { name } of games) expect(cards.filter(({ text }) => isNamed(name, text))).toEqual([]);
    }
  });

  test("is about another game every time, and its cover can hang anywhere", async () => {
    const riddles = await wholeDeck("abc123");
    expect(new Set(riddles.map(({ answer }) => answer)).size).toBe(riddles.length);
    expect(new Set(riddles.map(({ answer, games }) => games.findIndex(({ id }) => id === answer))).size).toBeGreaterThan(3);
  });

  test("is the same for everybody who opens its address, and another deck begins with another one", async () => {
    const round = { deck: "abc123", number: 2 };
    expect(await findRiddle(sql, round)).toEqual(await findRiddle(sql, round));
    const answers = async (deck: string) => (await wholeDeck(deck)).map(({ answer }) => answer);
    expect(await answers("abc124")).not.toEqual(await answers("abc123"));
  });

  test("has no word that a name says", () => {
    expect(isNamed("Plants vs. Zombies", "zombies")).toBe(true);
    expect(isNamed("Castlevania: Symphony of the Night", "castles and swords")).toBe(true);
    expect(isNamed("The Witcher 3", "views from the side")).toBe(false);
  });

  test("leaves out only words that there are", () => {
    expect([...NO_HELP].filter((key) => !WORDS.has(key))).toEqual([]);
  });
});

describe("a round", () => {
  test("has an address, and a new deck gets one that can be read", () => {
    const round = newDeck();
    expect(readRound(new URL(guessPath("both", round), "https://site.example").searchParams)).toEqual(round);
    expect(guessPath("critics", { deck: "abc123", number: 4 })).toBe("/which-game?round=abc123-4&side=critics");
    for (const wrong of ["", "abc123", "abc123-0", "abc123-1000", "ABC123-1", "abc123-1-1"]) expect(readRound(new URLSearchParams({ round: wrong }))).toBeNull();
  });

  test("turns over the card that was pressed, or else the next one", () => {
    expect(turnOver(START, 6, 4).up).toEqual([0, 4]);
    expect(turnOver(turnOver(START, 6, 1), 6).up).toEqual([0, 1, 2]);
    const all = { ...START, up: [0, 1, 2, 3, 4, 5] };
    expect(turnOver(all, 6)).toBe(all);
  });

  test("a wrong guess costs a card, and only once", () => {
    const wrong = guess(START, 6, 7, 8);
    expect(wrong).toEqual({ up: [0, 1], wrong: [7], isFound: false });
    expect(guess(wrong, 6, 7, 8)).toBe(wrong);
  });

  test("ends with the right guess", () => {
    const found = guess(START, 6, 8, 8);
    expect(found).toEqual({ up: [0], wrong: [], isFound: true });
    expect(guess(found, 6, 7, 8)).toBe(found);
    expect(turnOver(found, 6)).toBe(found);
  });
});

describe("the page", () => {
  test("shuffles a deck and says so in the address, with the side that was picked", async () => {
    const response = await open("/which-game?side=critics");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toMatch(/^\/which-game\?round=[a-z0-9]{6}-\d+&side=critics$/);
  });

  test("shows one card, five covers and nothing that says which one it is", async () => {
    const { round, riddle } = (await findRiddle(sql, { deck: "abc123", number: 1 }))!;
    const html = await (await open(guessPath("both", round))).text();
    const shown = html.slice(html.indexOf("<main"), html.indexOf("</main>")).replaceAll("&#x27;", "'");
    expect(shown).toContain(riddle.cards[0]!.text);
    expect(shown.match(/class="play-card"/g)).toHaveLength(6);
    expect(shown.match(/class="play-face"/g)).toHaveLength(1);
    expect(shown.match(/class="guess-name"/g)).toHaveLength(5);
    expect(shown).not.toContain("data-right");
  });

  test("a deck that is through leads to a new one", async () => {
    const response = await open("/which-game?round=abc123-999");
    expect([response.status, response.headers.get("location")]).toEqual([302, "/which-game"]);
  });

  test("has one address for search engines, however many rounds there are", async () => {
    vi.stubEnv("GOODPLAY_URL", "https://goodplay.example");
    expect(await (await open("/which-game?round=abc123-1")).text()).toContain('<link rel="canonical" href="https://goodplay.example/which-game"/>');
    expect(await (await open("/sitemaps/pages-1.xml")).text()).toContain("<loc>https://goodplay.example/which-game</loc>");
  });

  test("has its link on the page for finding by feel, and the old address leads there", async () => {
    expect(await (await open("/")).text()).toContain('href="/which-game"');
    const response = await open("/draw?feeling=feel.fear&side=players");
    expect([response.status, response.headers.get("location")]).toEqual([301, "/which-game?side=players"]);
  });
});
