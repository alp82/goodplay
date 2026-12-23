import { getFilterOptions } from "../../core/catalog/overview.ts";
import { readCatalogQuery } from "../../core/catalog/query.ts";
import { MOST_GAMES, readForm, type TasteForm } from "../../core/taste/verdicts.ts";
import { sql } from "../database.server";
import { askByFeel } from "../feel/ideas.server.ts";
import { ANY_GAME, readMix } from "../feel/query.ts";
import { cardsOf, describeTaste, gamesFor, gamesToAsk, matchFor, ownFit } from "../taste/answers.server.ts";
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
  const answer = ANSWERS[params.what as keyof typeof ANSWERS] as ((form: TasteForm, body: Body) => Promise<unknown>) | undefined;
  if (!answer) return refuse(404);
  if (request.method !== "POST") return refuse(405);
  const body = await readBody(request);
  const form = body && readForm(body.form);
  if (!form) return refuse(400);
  try {
    return Response.json(await answer(form, body), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    // Without the error itself: one from the database can hold the games that were asked for.
    console.error(`Working out a taste failed (${params.what}): ${error instanceof Error ? error.name : "unknown error"}`);
    return refuse(500);
  }
}

/** There is nothing to see here without a taste. */
export const loader = () => refuse(405);

const ANSWERS = {
  /** The portrait and the games for them. */
  games: (form: TasteForm, { search, kind }: Body) => {
    const { platform, from, to } = readCatalogQuery(new URLSearchParams(typeof search === "string" ? search : ""));
    return gamesFor(sql, form, { among: { ...ANY_GAME, platform, from, to }, kind: typeof kind === "number" ? kind : null });
  },
  /** Which games to ask about next, and what is known so far. */
  ask: async (form: TasteForm, { table, passed, count }: Body) => {
    const [games, portrait] = await Promise.all([
      gamesToAsk(sql, form, { table: ids(table, MOST_ON_THE_TABLE), passed: ids(passed, MOST_PASSED), count: Math.min(MOST_ON_THE_TABLE, Math.max(0, Math.round(Number(count) || 0))) }),
      describeTaste(sql, form),
    ]);
    return { games, portrait };
  },
  /** How well one game fits. */
  match: (form: TasteForm, { id }: Body) => matchFor(sql, form, ids([id], 1)[0] ?? 0),
  /** The games of a list, to show them. */
  cards: (_form: TasteForm, { games }: Body) => cardsOf(sql, ids(games, MOST_GAMES)),
  /** Finding by feel, with their taste. Null while too little is known about it. */
  feel: async (form: TasteForm, { search }: Body) => {
    const query = new URLSearchParams(typeof search === "string" ? search : "");
    const own = await ownFit(sql, form);
    if (!own) return null;
    const [answer, { platforms }] = await Promise.all([askByFeel(sql, readMix(query), readCatalogQuery(query).page, own), getFilterOptions(sql)]);
    return { ...answer, platforms };
  },
};

export type Answers = { [What in keyof typeof ANSWERS]: Awaited<ReturnType<(typeof ANSWERS)[What]>> };

const refuse = (status: number) => new Response(null, { status });

const ids = (from: unknown, most: number): number[] =>
  (Array.isArray(from) ? from : []).filter((id): id is number => Number.isInteger(id) && id > 0 && id < 1_000_000_000).slice(0, most);

async function readBody(request: Request): Promise<Body | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MOST_BYTES) return null;
  try {
    const text = await request.text();
    const body: unknown = text.length > MOST_BYTES ? null : JSON.parse(text);
    return typeof body === "object" && body !== null ? (body as Body) : null;
  } catch {
    return null;
  }
}
