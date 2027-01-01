import { listGames } from "../lists/find.server.ts";
import { readSide } from "../../core/catalog/query.ts";
import { turnsFor } from "../../core/catalog/search.ts";
import { readComputer } from "../../core/computer/index.ts";
import { MOST_RESULTS } from "../../core/feel/index.ts";
import { logFailure } from "../../core/log.ts";
import { MOST_GAMES, readForm, type TasteForm } from "../../core/taste/verdicts.ts";
import { calculate, isBusyFor, TRY_AGAIN_AFTER, type Visitor, visitorOf } from "../calculating/ask.server.ts";
import { canAskAgain } from "../calculating/crew.ts";
import { sameCatalog, sql } from "../database.server";
import { leftOfOwn, ownByFeel, queryOf } from "../feel/found.server.ts";
import { gamesNamed } from "../feel/named.server.ts";
import { readWallFilters } from "../taste/platforms.ts";
import { readMix } from "../feel/query.ts";
import { planet } from "../planet.server.ts";
import { JSON_BYTES } from "../body.ts";
import { readJson } from "../read-json.server.ts";
import { cardsOf } from "../taste/answers.server.ts";
import { wordPlanet } from "../word-planet.server.ts";
import { readWall } from "../word-planet/walls.server.ts";
import { inOwnTitles } from "../titles.server.ts";
import type { Route } from "./+types/taste";

/** A form with thousands of games is smaller than this. */
const MOST_BYTES = JSON_BYTES["taste/:what"];
const [MOST_ON_THE_TABLE, MOST_PASSED, MOST_DEALT] = [24, 400, 24];
/** So many words can be open together. */
const TOGETHER = 3;

type Body = Record<string, unknown>;

/**
 * Everything that is worked out from somebody's own games. The browser sends
 * them in the body of the request and never in an address, because addresses
 * end up in logs and in the history. Nothing here is stored, and an error says
 * nothing about what was sent.
 */
export async function action({ request, params }: Route.ActionArgs) {
  const { what } = params;
  if (!isAnswered(what)) return refuse(404);
  if (request.method !== "POST") return refuse(405);
  const visitor = visitorOf(request);
  // Nothing is read for somebody who has to come again.
  if (isBusyFor(visitor) && !NEEDS_NO_WORKER.includes(what)) return refuse(503);
  const body = await readJson(request, MOST_BYTES);
  const form = isRecord(body) ? readForm(body.form) : null;
  if (!isRecord(body) || !form) return refuse(400);
  try {
    if (!(await sameCatalog(request))) return refuse(412);
    const answer: (form: TasteForm, body: Body, visitor: Visitor) => Promise<unknown> = ANSWERS[what];
    return Response.json(await answer(form, body, visitor), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (canAskAgain(error)) return refuse(503);
    // Whoever has left gets no answer, and nothing is wrong.
    if (request.signal.aborted) return refuse(500);
    logFailure(`Working out a taste (${what})`, error);
    return refuse(500);
  }
}

/** There is nothing to see here without a taste. */
export const loader = () => refuse(405);

const ANSWERS = {
  /** The portrait and the games for them. */
  games: (form: TasteForm, { search, kind }: Body, visitor: Visitor) => calculate("games", { form, among: readWallFilters(searchIn(search)), kind: typeof kind === "number" ? kind : null }, visitor),
  /** Which games to ask about next, and what is known so far. */
  ask: (form: TasteForm, { table, passed, count, deal, search }: Body, visitor: Visitor) =>
    calculate("ask", { form, among: readWallFilters(searchIn(search)), table: ids(table, MOST_ON_THE_TABLE), passed: ids(passed, MOST_PASSED), count: upTo(MOST_ON_THE_TABLE, count), deal: deal === undefined ? null : upTo(MOST_DEALT, deal) }, visitor),
  /** How well one game fits. */
  match: (form: TasteForm, { id }: Body, visitor: Visitor) => calculate("match", { form, id: ids([id], 1)[0] ?? 0 }, visitor),
  /** The games of a list, to show them: as many as can have an opinion and as many as can have a state. */
  cards: (_form: TasteForm, { games }: Body) => cardsOf(sql, ids(games, 2 * MOST_GAMES)).then(inOwnTitles),
  /** The games with a name that somebody types, to say something about one of them. */
  named: (_form: TasteForm, { text }: Body) => gamesNamed(sql, typeof text === "string" ? text : ""),
  listGames: (_form: TasteForm, { text, page }: Body) => listGames(text, page),
  /** Finding by feel, with their taste. Null while too little is known about it. */
  feel: async (form: TasteForm, { search, open, computer }: Body, visitor: Visitor) => {
    const params = searchIn(search);
    const [mix, side] = [readMix(params), readSide(params)];
    const words = texts(open, TOGETHER);
    const [answer, own] = await Promise.all([calculate("feelForMe", { mix, page: 1, form }, visitor), ownByFeel(mix, form, visitor, readComputer(computer) !== null)]);
    return answer && own && { ...(computer ? { ...answer, games: answer.games.filter(({ id }) => own.games.includes(id)) } : answer), query: queryOf(mix, words, side), left: await leftOfOwn(own, words) };
  },
  /** The same games on the planet of words: its file, and which ones they are, so that their walls need no second look at a taste. */
  planet: async (form: TasteForm, { search, map, computer }: Body, visitor: Visitor) => {
    if (typeof map !== "string" || !(await planet.isNumberedLike(map))) return "other map";
    const pc = readComputer(computer);
    const own = await ownByFeel(readMix(searchIn(search)), form, visitor, pc !== null);
    const file = own && (await wordPlanet.only(new Set(own.games), pc ? await turnsFor(sql, pc) : undefined));
    return file && { file: Buffer.from(file).toString("base64"), games: own.games };
  },
  /** Those of them that have certain words. */
  wall: async (_form: TasteForm, { words, games, map, computer }: Body) => {
    if (typeof map !== "string" || !(await planet.isNumberedLike(map))) return "other map";
    return readWall(texts(words, TOGETHER), new Set(ids(games, MOST_RESULTS)), readComputer(computer));
  },
};

/** They only read from the catalog. */
const NEEDS_NO_WORKER: (keyof Answers)[] = ["cards", "named", "listGames", "wall"];

/** Not simply `in`, because every object also has things such as `valueOf`. */
const isAnswered = (what: string): what is keyof Answers => Object.hasOwn(ANSWERS, what);

export type Answers = { [What in keyof typeof ANSWERS]: Awaited<ReturnType<(typeof ANSWERS)[What]>> };

const refuse = (status: number) => new Response(null, { status, headers: status === 503 ? { "Retry-After": String(TRY_AGAIN_AFTER) } : {} });

const isRecord = (value: unknown): value is Body => typeof value === "object" && value !== null;

const searchIn = (search: unknown) => new URLSearchParams(typeof search === "string" ? search : "");

const upTo = (most: number, count: unknown) => Math.min(most, Math.max(0, Math.round(Number(count) || 0)));

const texts = (from: unknown, most: number): string[] => [...new Set((Array.isArray(from) ? from : []).filter((text) => typeof text === "string"))].slice(0, most);

const ids = (from: unknown, most: number): number[] =>
  (Array.isArray(from) ? from : []).filter((id): id is number => Number.isInteger(id) && id > 0 && id < 1_000_000_000).slice(0, most);
