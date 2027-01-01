import { readFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { NETWORK_HEADER } from "../app/account/network.ts";
import { Crew } from "../app/calculating/crew.ts";
import { askOnce } from "../app/taste/ask.ts";
import { readTaste } from "../core/taste/taste.ts";
import { EMPTY_FORM, type Leaning, type TasteForm, type Verdict } from "../core/taste/verdicts.ts";
import { madeUpDatabase } from "./support/database.ts";
import type { Told } from "./support/made-up-worker.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();
let get: Awaited<ReturnType<typeof openSite>>;
/** Games that have a fingerprint, the best known first. */
let judged: number[];

beforeAll(async () => {
  judged = (await sql<{ id: number }[]>`select game_id as id from fingerprints join catalog using (game_id) order by popularity desc, game_id`).map(({ id }) => id);
  get = await openSite(sql);
}, 60_000);
afterEach(() => vi.restoreAllMocks());

const post = (what: string, body: unknown, signal?: AbortSignal) =>
  get(`/taste/${what}`, { method: "POST", headers: { "content-type": "application/json", [NETWORK_HEADER]: "203.0.113.7" }, body: typeof body === "string" ? body : JSON.stringify(body), ...(signal && { signal }) });
const answerTo = async <T>(what: string, body: unknown) => (await post(what, body)).json() as Promise<T>;

const formOf = (said: Partial<Record<Verdict, number[]>>, traits: Record<string, Leaning> = {}): TasteForm => ({
  ...EMPTY_FORM, traits, games: (Object.entries(said) as [Verdict, number[]][]).flatMap(([verdict, ids]) => ids.map((id) => ({ id, verdict, at: 1 }))),
});
/** Five loved games, two that weren't for them and one to play. */
const somebody = () => formOf({ loved: judged.slice(0, 5), no: judged.slice(5, 7), want: judged.slice(7, 8) });
type OwnWall = { portrait: { loved: number; kinds: { games: { id: number }[]; loved: number }[]; alone: { id: number }[] }; games: { id: number; why: { like: { id: number }[] }; unsure: boolean; longShot: boolean }[]; searched: number };

describe("the page of games for somebody", () => {
  test("is the same for everybody, because the server doesn't know who looks at it", async () => {
    const html = await (await get("/for-you")).text();
    expect(html).toContain("What have you loved?");
    const table = [...html.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id));
    expect(table).toHaveLength(8);
    expect(table.filter((id) => !judged.includes(id))).toEqual([]);
  });

  test("has no button that does nothing without JavaScript, and says why there is none", async () => {
    const html = await (await get("/for-you")).text();
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    const [without] = /<noscript>.*?<\/noscript>/s.exec(main)!;
    expect(without).toContain("Games for you need JavaScript");
    expect(without).toContain("<style>.taste-start, .taste-setup { display: none }</style>");
    expect(without).toMatch(/<a [^>]*href="\/"/);
    // All the controls belong to setup or to the start, both hidden above.
    expect(main.slice(0, main.indexOf('class="taste-setup"'))).not.toMatch(/<(button|input|select)/);
  });

  test("tells nobody without JavaScript that their games are on the way", async () => {
    const html = await (await get("/for-you", { headers: { host: "localhost", cookie: "goodplay.session_token=somebody" } })).text();
    expect(html).toContain('<h1 class="headline">Getting your games …</h1>');
    expect(/<main.*?(<noscript>.*?<\/noscript>)/s.exec(html)?.[1]).toMatch(/Games for you need JavaScript.*Games by feel/s);
  });

  test("never makes the browser ask for the links it shows, because here those are somebody's games", async () => {
    const html = await (await get("/for-you")).text();
    expect(/"routeDiscovery":\{"mode":"(\w+)"/.exec(html)?.[1]).toBe("initial");
    const asked = await get(`/__manifest?paths=${encodeURIComponent("/game/1-one")}&version=1`);
    expect(asked.status).toBe(404);
  });

  test("stands in the header of every page", async () => {
    for (const path of ["/", "/feel?more=weather.storm", "/how-the-score-works"]) expect(await (await get(path)).text()).toMatch(/href="\/for-you"/);
  });
});

describe("the games for somebody", () => {
  test("hang without those they know, and each says why", async () => {
    const { portrait, games } = await answerTo<OwnWall>("games", { form: somebody() });
    expect(portrait.loved).toBe(5);
    expect(games.length).toBeGreaterThan(8);
    expect(games.filter(({ id }) => judged.slice(0, 8).includes(id))).toEqual([]);
    for (const { why } of games.slice(0, 5)) for (const { id } of why.like) expect(judged.slice(0, 5)).toContain(id);
  });

  test("hang without those that they play or have played, and a state alone says nothing about their taste", async () => {
    const before = await answerTo<OwnWall>("games", { form: somebody() });
    const [playing, finished, wanted] = before.games.map(({ id }) => id);
    const form = { ...somebody(), states: [{ id: playing!, state: "playing", at: 2 }, { id: finished!, state: "finished", at: 2 }] } as TasteForm;
    const after = await answerTo<OwnWall>("games", { form });
    expect(after.games.length).toBeGreaterThan(8);
    expect(after.games.filter(({ id }) => [playing, finished].includes(id))).toEqual([]);
    expect(after.portrait).toEqual(before.portrait);
    const level = async (one: TasteForm) => (await answerTo<{ level: string; place: number }>("match", { form: one, id: wanted }));
    expect(await level(form)).toEqual(await level(somebody()));
    const found = await answerTo<{ games: { id: number }[] }>("feel", { form, search: "?more=weather.storm&me=1" });
    expect(found.games.filter(({ id }) => [playing, finished].includes(id))).toEqual([]);
    type Answer = { deal: { games: { id: number }[] } };
    const { deal } = await answerTo<Answer>("ask", { form, table: [], count: 2, deal: 24 });
    expect(deal.games.filter(({ id }) => [playing, finished].includes(id))).toEqual([]);
  });

  test("say the same about a game as its own page does, and none is there that is probably not for them", async () => {
    const { games } = await answerTo<OwnWall>("games", { form: somebody() });
    const levels: string[] = [];
    for (const { id } of games) levels.push((await answerTo<{ level: string }>("match", { form: somebody(), id })).level);
    expect(levels).not.toContain("hardly");
    const unsure = levels.map((level, index) => !games[index]!.longShot && ["open", "unknown"].includes(level));
    expect(games.map((game) => game.unsure)).toEqual(unsure);
  });

  test("a taste shows the games that somebody loved, each in one place", async () => {
    const { portrait: { kinds, alone, loved } } = await answerTo<OwnWall>("games", { form: somebody() });
    const shown = [...kinds.flatMap(({ games }) => games), ...alone].map(({ id }) => id);
    expect(shown.toSorted((a, b) => a - b)).toEqual(judged.slice(0, 5).toSorted((a, b) => a - b));
    expect(kinds.reduce((sum, kind) => sum + kind.loved, alone.length)).toBe(loved);
  });

  test("accept a game on either chosen platform, only once, and keep the way to play on the same platform", async () => {
    const form = somebody();
    const { games } = await answerTo<OwnWall>("games", { form });
    const [first, second, both] = games.map(({ id }) => id);
    const search = "platform=tin&platform=box";
    await sql`insert into terms (kind, id, name, slug, game_count) values ('platform', 900, 'Tin', 'tin', 2), ('platform', 901, 'Box', 'box', 2)`;
    await sql`update catalog set platform_ids = '{900}', plays = '{900:two-on-one-screen}' where game_id = ${first!}`;
    await sql`update catalog set platform_ids = '{901}', plays = '{901:two-on-one-screen}' where game_id = ${second!}`;
    await sql`update catalog set platform_ids = '{900,901,902}', plays = '{902:two-on-one-screen}' where game_id = ${both!}`;
    const wall = async (filters: string) => (await answerTo<OwnWall>("games", { form, search: filters })).games.map(({ id }) => id).toSorted();
    expect(await wall(search)).toEqual([first, second, both].toSorted());
    expect(await wall(search + "&play=two-on-one-screen")).toEqual([first, second].toSorted());
    const { deal } = await answerTo<{ deal: { games: { id: number }[] } }>("ask", { form, search, deal: 24 });
    expect(deal.games.length).toBeGreaterThan(0);
    for (const { id } of deal.games) expect([first, second, both]).toContain(id);
  });

  test("keep to the years that were chosen", async () => {
    const [{ from, to }] = await sql<[{ from: number; to: number }]>`
      select percentile_disc(0.25) within group (order by release_year) as from, percentile_disc(0.75) within group (order by release_year) as to from catalog where game_id = any(${judged}::int[])`;
    const { games } = await answerTo<OwnWall>("games", { form: somebody(), search: `?from=${from}&to=${to}` });
    expect(games.length).toBeGreaterThan(0);
    expect(await sql`select game_id from catalog where game_id = any(${games.map(({ id }) => id)}::int[]) and not (release_year between ${from} and ${to})`).toEqual([]);
  });

  test("keep to what they can play with somebody", async () => {
    const { games } = await answerTo<OwnWall>("games", { form: somebody() });
    const forTwo = games.slice(0, 2).map(({ id }) => id);
    await sql`update catalog set plays = '{alone,two-on-one-screen}' where game_id = any(${forTwo}::int[])`;
    const { games: hung } = await answerTo<OwnWall>("games", { form: somebody(), search: "?play=two-on-one-screen" });
    expect(hung.map(({ id }) => id).toSorted()).toEqual(forTwo.toSorted());
  });

  test("a word that somebody took out is still there, so that it can come back", async () => {
    const said = { loved: judged.slice(0, 5), no: judged.slice(5, 9) };
    type Words = { portrait: { kinds: { words: { key: string; out: boolean }[] }[]; against: { key: string; out: boolean }[] } };
    const all = ({ portrait: { kinds, against } }: Words) => [...kinds.flatMap(({ words }) => words), ...against];
    const [first] = all(await answerTo<Words>("games", { form: formOf(said) })).filter(({ out }) => !out);
    const after = all(await answerTo<Words>("games", { form: formOf(said, { [first!.key]: "either" }) }));
    expect(after.filter(({ key }) => key === first!.key)).toEqual([{ ...first, out: true }]);
  });

  test("a surprise hangs only among enough games that fit", async () => {
    const { games } = await answerTo<OwnWall>("games", { form: somebody() });
    const surprises = games.flatMap(({ longShot }, index) => (longShot ? [index] : []));
    const fitting = surprises.map((at) => games.slice(0, at).filter(({ unsure, longShot }) => !unsure && !longShot).length);
    expect(fitting.filter((count, index) => count < 5 * (index + 1))).toEqual([]);
  });

  test("need three loved games first", async () => {
    expect((await answerTo<OwnWall>("games", { form: formOf({ loved: judged.slice(0, 2), no: judged.slice(5, 9) }) })).games).toEqual([]);
  });

  test("a game that nobody has described yet doesn't count", async () => {
    const [{ id }] = await sql<[{ id: number }]>`
      select game_id as id from catalog c where not exists (select from fingerprints f where f.game_id = c.game_id) and not exists (select from fingerprint_families f where f.game_id = c.game_id) order by game_id limit 1`;
    expect((await answerTo<OwnWall>("games", { form: formOf({ loved: [...judged.slice(0, 3), id] }) })).portrait.loved).toBe(3);
    expect(await answerTo("match", { form: somebody(), id })).toMatchObject({ level: null, unknown: true });
  });

  test("a word about a port counts for the game itself, and the last one counts", async () => {
    const [port] = await sql<{ id: number; judged: number }[]>`
      select f.game_id as id, f.judged_game_id as judged from fingerprint_families f join fingerprints p on p.game_id = f.judged_game_id where f.game_id <> f.judged_game_id order by 1 limit 1`;
    const family = port ?? { id: judged[1]!, judged: judged[0]! };
    if (!port) await sql`insert into fingerprint_families (game_id, judged_game_id) values (${family.id}, ${family.judged}) on conflict (game_id) do update set judged_game_id = excluded.judged_game_id`;
    const taste = await readTaste(sql, { ...EMPTY_FORM, games: [{ id: family.judged, verdict: "loved", at: 1 }, { id: family.id, verdict: "no", at: 2 }] });
    expect(taste!.known).toEqual([{ row: taste!.feel.prints.row.get(family.judged), verdict: "no" }]);
  });
});

describe("one game and somebody", () => {
  test("says how well it fits, in a level and with reasons", async () => {
    const { games } = await answerTo<OwnWall>("games", { form: somebody() });
    const match = await answerTo<{ level: string; place: number; missing: number }>("match", { form: somebody(), id: games[0]!.id });
    expect(match).toMatchObject({ unknown: false, missing: 0 });
    expect(["made", "yours"]).toContain(match.level);
    expect(match.place).toBeGreaterThan(0.9);
  });

  test("says how many loved games are still missing", async () => {
    expect(await answerTo("match", { form: formOf({ loved: judged.slice(0, 1) }), id: judged[9] })).toMatchObject({ level: null, missing: 2 });
  });

  test("on the game's page there is nothing about anybody until the browser asks", async () => {
    const response = await get(`/game/${judged[0]}-x`);
    const html = await (await get(response.headers.get("location")!)).text();
    expect(html).toContain("You and this game");
    expect(html).not.toMatch(/Made for you|Your kind of game|Probably not for you/);
  });
});

describe("finding by feel, and for me", () => {
  type Found = { games: { id: number }[]; total: number };

  test("brings the games that fit both first, and leaves out those they have played", async () => {
    const search = "?more=weather.storm&me=1";
    const [forAll, forThem] = await Promise.all([answerTo<Found | null>("feel", { form: formOf({ loved: judged.slice(0, 2) }), search }), answerTo<Found>("feel", { form: somebody(), search })]);
    // Too little is known about the first one, so the page keeps the wall for everybody.
    expect(forAll).toBeNull();
    expect(forThem.games.length).toBeGreaterThan(0);
    expect(forThem.games.filter(({ id }) => judged.slice(0, 7).includes(id))).toEqual([]);
  });

  test("a link with it opens for everybody", async () => {
    const response = await get("/feel?more=weather.storm&me=1");
    expect(response.status).toBe(200);
    expect(await response.text()).toMatch(/<h1[^>]*>.*Storm/s);
  });
});

describe("asking about games at the start", () => {
  test("a love awaiting a fingerprint stays on the shelf without unlocking suggestions", async () => {
    const [{ id }] = await sql<[{ id: number }]>`
      select game_id as id from catalog c where not exists (select from fingerprints f where f.game_id = c.game_id)
        and not exists (select from fingerprint_families f where f.game_id = c.game_id) order by game_id limit 1`;
    const loved = [...judged.slice(0, 2), id];
    const form = formOf({ loved });
    expect(await answerTo("ask", { form, count: 2, deal: 5 })).toMatchObject({ deal: { counted: 2, waiting: [id], games: [], loved: loved.map((game) => ({ id: game })) } });
  });
  test("brings new ones, and what is known so far", async () => {
    const [table, passed] = [judged.slice(8, 12), judged.slice(12, 14)];
    const { games, portrait } = await answerTo<{ games: { id: number }[]; portrait: { loved: number } }>("ask", { form: somebody(), table, passed, count: 5 });
    expect(games).toHaveLength(5);
    expect(games.filter(({ id }) => judged.slice(0, 14).includes(id))).toEqual([]);
    expect(portrait.loved).toBe(5);
  });

  test("brings the games for them along, and none that lies on the table", async () => {
    type Answer = { games: unknown[]; portrait: null; deal: { games: { id: number }[]; loved: { id: number }[] } };
    const { deal, portrait } = await answerTo<Answer>("ask", { form: somebody(), table: [], count: 2, deal: 5 });
    expect(portrait).toBeNull();
    expect(deal.games).toHaveLength(5);
    const wall = (await answerTo<OwnWall>("games", { form: somebody() })).games.map(({ id }) => id);
    expect(wall).toEqual(expect.arrayContaining(deal.games.map(({ id }) => id)));
    const loved = somebody().games.filter(({ verdict }) => verdict === "loved").map(({ id }) => id);
    expect(deal.loved.map(({ id }) => id)).toEqual(loved.slice(-24));
    const [first] = deal.games;
    expect((await answerTo<Answer>("ask", { form: somebody(), table: [first!.id], count: 2, deal: 5 })).deal.games.map(({ id }) => id)).not.toContain(first!.id);
  });

  test("has no games for whoever has loved too few, and never more than the page needs", async () => {
    type Answer = { deal: { games: unknown[] } };
    expect((await answerTo<Answer>("ask", { form: formOf({ loved: judged.slice(0, 2) }), count: 2, deal: 5 })).deal.games).toEqual([]);
    expect((await answerTo<Answer>("ask", { form: somebody(), count: 2, deal: 100_000 })).deal.games.length).toBeLessThanOrEqual(24);
  });

  test("a page from before the row still gets what it reads", async () => {
    const { portrait, deal } = await answerTo<{ portrait: { loved: number; kinds: unknown[] }; deal: null }>("ask", { form: somebody(), count: 2 });
    expect(portrait.kinds.length).toBeGreaterThan(0);
    expect(deal).toBeNull();
  });

  test("never brings more than a table holds, whatever is asked for", async () => {
    expect((await answerTo<{ games: unknown[] }>("ask", { form: EMPTY_FORM, count: 100_000 })).games.length).toBeLessThanOrEqual(24);
    expect((await answerTo<{ games: unknown[] }>("ask", { form: EMPTY_FORM, count: "many", table: "all" })).games).toEqual([]);
  });
});

describe("what somebody says about games is theirs", () => {
  const WHATS = ["games", "ask", "match", "cards", "named", "listGames", "feel", "planet", "wall"];
  const bodyFor = () => ({ form: { ...somebody(), traits: { "weather.storm": "for" }, states: [{ id: judged[10], state: "playing", at: 1 }] }, id: judged[9], games: judged.slice(0, 8), search: "?more=weather.storm&me=1", table: judged.slice(9, 11), count: 4, deal: 4, text: "Ashfall" });

  /** Every table with all that is in it, in one short text for each. */
  async function everything(): Promise<Record<string, string>> {
    const tables = await sql<{ name: string }[]>`select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`;
    const all: Record<string, string> = {};
    for (const { name } of tables) all[name] = (await sql<[{ all: string }]>`select count(*) || ' ' || coalesce(md5(string_agg(t::text, '|' order by t::text)), '') as all from ${sql(name)} t`)[0].all;
    return all;
  }
  /** Everything that a server could write to its log. */
  function listen() {
    const said: string[] = [];
    for (const name of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, name).mockImplementation((...parts: unknown[]) => void said.push(parts.map((part) => (part instanceof Error ? `${part.stack} ${JSON.stringify(part, Object.getOwnPropertyNames(part))}` : String(part))).join(" ")));
    for (const stream of [process.stdout, process.stderr]) vi.spyOn(stream, "write").mockImplementation((text) => (said.push(String(text)), true));
    return said;
  }

  test("the server stores none of it", async () => {
    const before = await everything();
    expect(Object.keys(before).length).toBeGreaterThan(10);
    for (const what of WHATS) expect((await post(what, bodyFor())).status).toBe(200);
    expect(await everything()).toEqual(before);
  });

  test("the server writes none of it to its log", async () => {
    const said = listen();
    for (const what of WHATS) {
      await post(what, bodyFor());
      // The same for somebody who doesn't wait for the answer.
      const visitor = new AbortController();
      const answer = post(what, bodyFor(), visitor.signal);
      setImmediate(() => visitor.abort());
      await answer.catch(() => {});
    }
    // What a worker says is on its way for a moment longer than its answer.
    await post("games", bodyFor());
    vi.restoreAllMocks();
    expect(said).toEqual([]);
  });

  test("what a worker would write is heard here too", async () => {
    const crew = new Crew(new URL("support/made-up-worker.ts", import.meta.url), { workers: 1, waiting: 1, patience: 60_000 });
    const said = listen();
    await crew.ask({ do: "say", text: "Celeste" } satisfies Told);
    await crew.close();
    vi.restoreAllMocks();
    // On a busy computer the workers of the test before may be replaced just now, and that is written as well.
    expect(said).toContain("Celeste\n");
  });

  test("not even when something breaks, because an error of the database holds the games that were asked for", async () => {
    await sql`alter table catalog rename to catalog_that_is_gone`;
    const said = listen();
    const answers = await Promise.all(["cards", "feel"].map((what) => post(what, bodyFor())));
    vi.restoreAllMocks();
    await sql`alter table catalog_that_is_gone rename to catalog`;
    expect(answers.map(({ status }) => status)).toEqual([500, 500]);
    expect(await Promise.all(answers.map((answer) => answer.text()))).toEqual(["", ""]);
    expect(said).toHaveLength(2);
    for (const line of said) expect(line).toMatch(/Working out a taste \((cards|feel)\) failed: PostgresError 42P01( at \w+ \([\w.]+:\d+\))?$/);
  });

  test("nobody on the way may keep an answer", async () => {
    for (const what of WHATS) expect((await post(what, bodyFor())).headers.get("cache-control")).toBe("no-store");
  });

  test("the browser sends it in the body and never in an address, and the names stay there", async () => {
    const sent: { address: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (address: string, init: RequestInit) => (sent.push({ address, init }), Response.json(null)));
    const form: TasteForm = { ...EMPTY_FORM, games: [{ id: 123_456, name: "Celeste", verdict: "loved", at: 1 }], states: [{ id: 654_321, name: "Hades", state: "playing", at: 1 }] };
    await askOnce("feel", form, { search: "?more=feel.calm" }, new AbortController().signal);
    vi.unstubAllGlobals();
    expect(sent).toHaveLength(1);
    const [{ address, init }] = sent as [(typeof sent)[0]];
    expect(address).toBe("/taste/feel");
    expect(init).toMatchObject({ method: "POST", cache: "no-store" });
    expect(init.body).toContain("123456");
    expect(init.body).toContain("654321");
    expect(init.body).not.toMatch(/Celeste|Hades/);
  });

  test("a name that somebody types brings its games, and stands in no address", async () => {
    const { text, games } = await answerTo<{ text: string; games: { id: number; name: string }[] }>("named", bodyFor());
    expect(text).toBe("Ashfall");
    expect(games.length).toBeGreaterThan(0);
    for (const { name } of games) expect(name).toMatch(/ashfall/i);
    // The field on "For you" is a component, so what it asks for is read in its code.
    expect(readFileSync("app/components/taste/find.tsx", "utf8")).not.toMatch(/\/feel\/suggest|useFetcher|encodeURI|URLSearchParams/);
  });
});

describe("a request that makes no sense", () => {
  test("is refused without a word", async () => {
    for (const body of ["{", "[]", "null", { form: null }, { form: { ...EMPTY_FORM, version: 99 } }, {}]) {
      const response = await post("games", body);
      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
    }
    // Every object has the last three, and none of them is an answer.
    for (const what of ["everything", "valueOf", "constructor", "__proto__"]) expect((await post(what, { form: EMPTY_FORM })).status).toBe(404);
    expect((await get("/taste/games")).status).toBe(405);
  });

  test("is refused when it is far bigger than any list of games", async () => {
    expect((await post("games", { form: EMPTY_FORM, more: "x".repeat(500_000) })).status).toBe(400);
  });
});
