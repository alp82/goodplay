import { type CatalogQuery, LAST_PAGE, PAGE_SIZE, readCatalogQuery } from "../../core/catalog/query.ts";
import { catalogHint, turnsFor } from "../../core/catalog/search.ts";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { JSON_BYTES } from "../body.ts";
import { CHARTS } from "../charts/address.ts";
import { bothParts, findScored, findUnscored, readHanging } from "../charts/charts.server.ts";
import { type Computer, readComputer, readNeeds } from "../../core/computer/index.ts";
import type { FoundPage } from "../../core/find/index.ts";
import { sql } from "../database.server.ts";
import { leftByFeel, queryOf } from "../feel/found.server.ts";
import { isEmptyMix, readMix } from "../feel/query.ts";
import { readFound } from "../found.server.ts";
import { planet } from "../planet.server.ts";
import { examplesOf } from "../word-planet.server.ts";
import { fileFor, gamesAmong } from "../word-planet/among.server.ts";
import { readWall } from "../word-planet/walls.server.ts";
import { wordCalled } from "../word-planet/words.ts";
import { readJson } from "../read-json.server.ts";
import { findWished, gamesThatFeel } from "../wished.server.ts";
import type { Route } from "./+types/computer";

const headers = { "Cache-Control": "private, no-store" };
const reply = (value: unknown) => Response.json(value, { headers });
const refuse = (status: number) => new Response(null, { status, headers });
export const loader = () => refuse(405);

/** The same games as without a computer. Only a list of the best has a second part. */
async function pageOf(query: CatalogQuery, isRest: boolean, request: Request, computer: Computer) {
  if (query.sort !== "best") return findWished(query, request, { computer, withPlaces: false });
  if (isRest) {
    const unscored = await findUnscored(query, request, { computer });
    return unscored.without ? { ...unscored, games: [] } : unscored;
  }
  const scored = await findScored(query, request, { computer });
  return scored.without ? bothParts(scored, await findUnscored({ ...query, page: 1 }, request, { computer })).found : scored;
}

type Answer = (asked: { url: URL; request: Request; pc: Computer }) => Promise<unknown>;
/** Each of them reads its wish from the address, as its page does, and the computer from the body. */
const ANSWERS = new Map(Object.entries<Answer>({
  game: async ({ url, pc }) => catalogHint((await readNeeds(sql)).get(Number(url.searchParams.get("id"))), pc),
  "top-games": topGames,
  /** "All games": all that the page shows of what was found. */
  games: ({ url, request, pc }) => readFound(readCatalogQuery(url.searchParams), request, pc),
  /** Only its planet, for as long as somebody points at a choice. */
  found: async ({ url, request, pc }) => (await readFound(readCatalogQuery(url.searchParams), request, pc)).planet,
  /** By feel: the planet of words with what is left, the wall of some words, and what stands around both. */
  words: async ({ url, request, pc }) => {
    if (!(await isSameMap(url))) return OTHER;
    const file = await fileFor(readMix(url.searchParams), pc, visitorOf(request));
    return file && Buffer.from(file).toString("base64");
  },
  wall: async ({ url, request, pc }) => {
    if (!(await isSameMap(url))) return OTHER;
    return readWall(wordsIn(url), await gamesAmong(readMix(url.searchParams), visitorOf(request), true), pc);
  },
  feel: feelFor,
}));
/** The server has numbered its games anew since the page came. */
const OTHER = "other map";
const isSameMap = async (url: URL) => planet.isNumberedLike(url.searchParams.get("map") ?? "");
const wordsIn = (url: URL): string[] => [...new Set(url.searchParams.get("of")?.split(",").filter(Boolean))];

async function topGames({ url, request, pc }: Parameters<Answer>[0]) {
  const query = CHARTS.read(url.searchParams);
  const start = Number(url.searchParams.get("offset"));
  const page = 1 + start / PAGE_SIZE;
  if (!Number.isSafeInteger(page) || page < 1 || page > LAST_PAGE) return undefined;
  const needs = await readNeeds(sql);
  const isRest = url.searchParams.has("rest");
  const batch = ({ games, pageCount }: Pick<FoundPage, "games" | "pageCount">) => ({ games: games.map((game) => ({ ...game, hint: catalogHint(needs.get(game.id), pc) })), more: games.length === PAGE_SIZE && page < pageCount });
  if (isRest || page !== query.page) return batch(await pageOf({ ...query, page }, isRest, request, pc));
  // With its first games comes all that stands around the list, so that everything changes at once.
  const { found: { games, ...found }, rest: _, ...around } = await readHanging(query, request, pc);
  return { ...batch({ games, pageCount: found.pageCount }), around: { found, ...around } };
}

/** How many games are left, and with `list` those of the list that stands there without a planet. */
async function feelFor({ url, request, pc }: Parameters<Answer>[0]) {
  const [mix, open, visitor] = [readMix(url.searchParams), wordsIn(url).flatMap((slug) => wordCalled(slug) ?? []), visitorOf(request)];
  const query = queryOf(mix, open.map(({ slug }) => slug), "both");
  const left = await leftByFeel(query, visitor, true);
  if (!url.searchParams.has("list")) return { left };
  const [among, turnOf] = await Promise.all([gamesAmong(mix, visitor, true), turnsFor(sql, pc)]);
  const answers = { ...mix, wishes: [...open.map(({ address }) => ({ key: address, amount: "more" as const })), ...mix.wishes.filter(({ key }) => !open.some(({ address }) => address === key))] };
  if (!among || isEmptyMix(answers)) return { left };
  const examples = open.length > 0 ? await examplesOf(open.map(({ address }) => address), among, turnOf) : (await gamesThatFeel(query, visitor)).filter((id) => among.has(id)).toSorted((a, b) => turnOf(a) - turnOf(b));
  const { games, pageCount } = await calculateForPage("feel", { mix: answers, page: 1, examples }, visitor);
  return { left, games: games.filter(({ id }) => among.has(id)), pageCount };
}

export async function action({ request, params, url }: Route.ActionArgs) {
  try {
    if (request.method !== "POST") return refuse(405);
    const answerTo = ANSWERS.get(params.what);
    if (!answerTo) return refuse(404);
    const pc = readComputer(await readJson(request, JSON_BYTES["computer/:what"]));
    if (!pc) return refuse(400);
    const answer = await answerTo({ url, request, pc });
    return answer === undefined ? refuse(400) : reply(answer);
  } catch {
    return refuse(503);
  }
}
