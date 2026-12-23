import { readCatalogQuery } from "../../core/catalog/query.ts";
import { MOST_GAMES, readForm, type TasteForm } from "../../core/taste/verdicts.ts";
import { calculate, isBusy, TRY_AGAIN_AFTER } from "../calculating/ask.server.ts";
import { NoAnswer } from "../calculating/crew.ts";
import { sql } from "../database.server";
import { gamesNamed } from "../feel/named.server.ts";
import { readPlatforms } from "../feel/platforms.server.ts";
import { ANY_GAME, readMix } from "../feel/query.ts";
import { readJson } from "../read-json.server.ts";
import { cardsOf } from "../taste/answers.server.ts";
import type { Route } from "./+types/taste";

/** A form with thousands of games is smaller than this. */
const MOST_BYTES = 400_000;
const [MOST_ON_THE_TABLE, MOST_PASSED] = [24, 400];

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
  // Nothing is read for somebody who has to come again.
  if (isBusy() && !NEEDS_NO_WORKER.includes(what)) return refuse(503);
  const body = await readJson(request, MOST_BYTES);
  const form = isRecord(body) ? readForm(body.form) : null;
  if (!isRecord(body) || !form) return refuse(400);
  try {
    const answer: (form: TasteForm, body: Body, signal: AbortSignal) => Promise<unknown> = ANSWERS[what];
    return Response.json(await answer(form, body, request.signal), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof NoAnswer && error.isPassing) return refuse(503);
    // Whoever has left gets no answer, and nothing is wrong.
    if (request.signal.aborted) return refuse(500);
    // Without the error itself: one from the database can hold the games that were asked for.
    console.error(`Working out a taste failed (${what}): ${error instanceof Error ? error.name : "unknown error"}`);
    return refuse(500);
  }
}

/** There is nothing to see here without a taste. */
export const loader = () => refuse(405);

const ANSWERS = {
  /** The portrait and the games for them. */
  games: (form: TasteForm, { search, kind }: Body, signal: AbortSignal) => {
    const { platform, from, to } = readCatalogQuery(searchIn(search));
    return calculate("games", { form, among: { ...ANY_GAME, platform, from, to }, kind: typeof kind === "number" ? kind : null }, { signal });
  },
  /** Which games to ask about next, and what is known so far. */
  ask: (form: TasteForm, { table, passed, count }: Body, signal: AbortSignal) => {
    const games = Math.min(MOST_ON_THE_TABLE, Math.max(0, Math.round(Number(count) || 0)));
    return calculate("ask", { form, table: ids(table, MOST_ON_THE_TABLE), passed: ids(passed, MOST_PASSED), count: games }, { signal });
  },
  /** How well one game fits. */
  match: (form: TasteForm, { id }: Body, signal: AbortSignal) => calculate("match", { form, id: ids([id], 1)[0] ?? 0 }, { signal }),
  /** The games of a list, to show them. */
  cards: (_form: TasteForm, { games }: Body) => cardsOf(sql, ids(games, MOST_GAMES)),
  /** The games with a name that somebody types, to say something about one of them. */
  named: (_form: TasteForm, { text }: Body) => gamesNamed(sql, typeof text === "string" ? text : ""),
  /** Finding by feel, with their taste. Null while too little is known about it. */
  feel: async (form: TasteForm, { search }: Body, signal: AbortSignal) => {
    const query = searchIn(search);
    const [answer, platforms] = await Promise.all([calculate("feelForMe", { mix: readMix(query), page: readCatalogQuery(query).page, form }, { signal }), readPlatforms()]);
    return answer && { ...answer, platforms };
  },
};

/** They only read from the catalog. */
const NEEDS_NO_WORKER: (keyof Answers)[] = ["cards", "named"];

/** Not simply `in`, because every object also has things such as `valueOf`. */
const isAnswered = (what: string): what is keyof Answers => Object.hasOwn(ANSWERS, what);

export type Answers = { [What in keyof typeof ANSWERS]: Awaited<ReturnType<(typeof ANSWERS)[What]>> };

const refuse = (status: number) => new Response(null, { status, headers: status === 503 ? { "Retry-After": String(TRY_AGAIN_AFTER) } : {} });

const isRecord = (value: unknown): value is Body => typeof value === "object" && value !== null;

const searchIn = (search: unknown) => new URLSearchParams(typeof search === "string" ? search : "");

const ids = (from: unknown, most: number): number[] =>
  (Array.isArray(from) ? from : []).filter((id): id is number => Number.isInteger(id) && id > 0 && id < 1_000_000_000).slice(0, most);
