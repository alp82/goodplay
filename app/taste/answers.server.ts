import { setImmediate } from "node:timers/promises";
import { readCatalogQuery } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import type { Database } from "../../core/db/client.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { type OwnFit, readAllowed, readCards } from "../../core/feel/search.ts";
import { askNext } from "../../core/taste/ask.ts";
import { type Level, levelOf, placeOf, reasonsFor } from "../../core/taste/match.ts";
import { againstOf, type Strand, strandsOf } from "../../core/taste/strands.ts";
import { readTaste, rowsOf, type Taste } from "../../core/taste/taste.ts";
import { EMPTY_FORM, ENOUGH_LOVED, type Leaning, type TasteForm } from "../../core/taste/verdicts.ts";
import { type Place, strandOf, wallFor } from "../../core/taste/wall.ts";
import type { Among } from "../feel/query.ts";
import { WORDS } from "../feel/words.ts";
import type { CoverSize } from "../wall/cover-size.ts";

/**
 * What the pages get about somebody's taste. They send along what the browser
 * keeps, all of this is worked out from it, and nothing of it stays here.
 */

/** A trait in a word that fits into a sentence. */
export interface TasteWord {
  key: string;
  text: string;
  /** From 0 to 1, how much it stands out. */
  much: number;
}

export type SmallGame = Pick<GameCard, "id" | "name" | "slug" | "coverImageId">;

export interface Portrait {
  /** One line for each kind of game that they love. */
  kinds: { words: TasteWord[]; games: SmallGame[] }[];
  /** Loved games that go with none of the others. */
  alone: SmallGame[];
  /** What seems to put them off. */
  against: TasteWord[];
  /** What they said about a trait themselves. */
  corrected: (TasteWord & { leaning: Leaning })[];
  loved: number;
  /** All games with a verdict that count, and those that nobody has described yet. */
  counted: number;
  waiting: number;
}

export interface OwnGame extends GameCard {
  /** How big its cover hangs: here by how well it fits, not by its score. */
  size: CoverSize;
  /** The kind of games it goes with, by its place in the portrait. */
  kind: number | null;
  longShot: boolean;
  why: Why;
}

/** Why a game fits, by loved games and in words, and what may not please. */
export interface Why {
  like: SmallGame[];
  shared: string[];
  but: { word: string; like: string | null }[];
}

export interface OwnMatch {
  level: Level | null;
  /** The share of all games that fit less, from 0 to 1. */
  place: number;
  why: Why;
  /** Traits that they love and that put them off, by address: the page lights up those of its own words that are among them. */
  yours: string[];
  off: string[];
  /** Nobody has described this game yet, so nothing can be said about it. */
  unknown: boolean;
  /** How many loved games are still missing before anything can be said. */
  missing: number;
}

const WORDS_FOR_A_KIND = 5;
const [MOST_ON_A_WALL, MOST_SHOWN_FOR_A_KIND] = [144, 24];
/** The best fitting game gets the biggest cover, and so many more the next smaller one. With a reason below each cover the wall has few columns, so a fourth size would fill the whole screen. */
const BIGGEST: [CoverSize, before: number][] = [[3, 1], [2, 14]];

export async function describeTaste(sql: Database, form: TasteForm): Promise<Portrait | null> {
  const taste = await readTaste(sql, form);
  return taste && portraitOf(sql, taste, strandsOf(taste));
}

/** Somebody's portrait and the games for them. `kind` keeps the wall to one kind of the games they love. */
export async function gamesFor(sql: Database, form: TasteForm, { among, kind }: { among: Among; kind: number | null }): Promise<{ portrait: Portrait; games: OwnGame[]; searched: number } | null> {
  const taste = await readTaste(sql, form);
  if (!taste) return null;
  const strands = strandsOf(taste);
  const allowed = await readAllowed(sql, taste.feel, { ...readCatalogQuery(new URLSearchParams()), ...among, page: 1, like: [], more: [], less: [], never: [] });
  const only = kind === null ? undefined : strands[kind];
  const places = taste.loved.length < ENOUGH_LOVED ? [] : wallFor(taste, only ? [only] : strands, (row) => allowed.has(row) && (!only || strandOf(taste, strands, row) === kind)).slice(0, MOST_ON_A_WALL);
  const [portrait, games] = await Promise.all([portraitOf(sql, taste, strands), dress(sql, taste, places, (row) => allowed.get(row)!.id)]);
  return { portrait, games: only ? games.map((game) => ({ ...game, kind })) : games, searched: allowed.size };
}

async function dress(sql: Database, taste: Taste, places: Place[], shown: (row: number) => number): Promise<OwnGame[]> {
  const against = againstOf(taste);
  const unnamed = withoutWord(taste);
  const reasons: ReturnType<typeof reasonsFor>[] = [];
  for (const { row } of places) {
    reasons.push(reasonsFor(taste, against, row, unnamed));
    // All of them together take a while, so the server goes on with other answers in between.
    await setImmediate();
  }
  const { gameIds } = taste.feel.prints;
  const named = reasons.flatMap(({ like, but }) => [...like, ...but.flatMap((one) => one.like ?? [])]).map((row) => gameIds[row]!);
  const cards = await readCards(sql, [...new Set([...places.map(({ row }) => shown(row)), ...named])]);
  return places.flatMap(({ row, better, strand, longShot }, index) => {
    const card = cards.get(shown(row));
    if (!card) return [];
    const size = BIGGEST.find(([, before]) => better < before)?.[0] ?? 1;
    return [{ ...card, size, kind: strand, longShot, why: whyOf(taste, reasons[index]!, cards) }];
  });
}

/** Which games to ask about next. */
export async function gamesToAsk(sql: Database, form: TasteForm, { table, passed, count }: { table: number[]; passed: number[]; count: number }): Promise<GameCard[]> {
  const taste = await readTaste(sql, form);
  if (!taste) return [];
  const rows = await rowsOf(sql, taste.feel, [...table, ...passed]);
  const known = (ids: number[]) => ids.flatMap((id) => rows.get(id) ?? []);
  const next = askNext(taste, { table: known(table), passed: known(passed), count }).map((row) => taste.feel.prints.gameIds[row]!);
  const cards = await readCards(sql, next);
  return next.flatMap((id) => cards.get(id) ?? []);
}

/** The first table, for somebody who hasn't said anything yet. */
export const firstTable = (sql: Database, count: number) => gamesToAsk(sql, EMPTY_FORM, { table: [], passed: [], count });

/** How well one game fits, for its own page. */
export async function matchFor(sql: Database, form: TasteForm, id: number): Promise<OwnMatch | null> {
  const taste = await readTaste(sql, form);
  if (!taste) return null;
  const row = (await rowsOf(sql, taste.feel, [id])).get(id);
  const missing = Math.max(0, ENOUGH_LOVED - taste.loved.length);
  const nothing: Why = { like: [], shared: [], but: [] };
  if (row === undefined || missing > 0) return { level: null, place: 0, why: nothing, yours: [], off: [], unknown: row === undefined, missing };
  const against = againstOf(taste);
  const reasons = reasonsFor(taste, against, row, withoutWord(taste));
  const { prints } = taste.feel;
  const cards = await readCards(sql, [...reasons.like, ...reasons.but.flatMap(({ like }) => like ?? [])].map((other) => prints.gameIds[other]!));
  const place = placeOf(taste, row);
  const addresses = (columns: number[]) => [...new Set(columns)].map((column) => prints.aspects[column]!.address);
  const having = (leaning: Leaning) => [...taste.leanings].flatMap(([column, own]) => (own === leaning ? [column] : []));
  return {
    level: levelOf(taste, row, place), place, why: whyOf(taste, reasons, cards), unknown: false, missing,
    yours: addresses([...having("for"), ...reasons.shared, ...strandsOf(taste).flatMap(({ traits }) => traits.map(({ column }) => column))]),
    off: addresses([...having("against"), ...reasons.but.map(({ column }) => column), ...against]),
  };
}

/** For finding by feel: how well each game fits, and which ones they know already. Null while too little is known. */
export async function ownFit(sql: Database, form: TasteForm): Promise<OwnFit | null> {
  const taste = await readTaste(sql, form);
  if (!taste || taste.loved.length < ENOUGH_LOVED) return null;
  const { value, known, shelf } = taste;
  const order = [...value.keys()].toSorted((a, b) => value[a]! - value[b]!);
  const place = new Float32Array(value.length);
  for (const [index, row] of order.entries()) place[row] = index / order.length;
  const played = new Set(known.filter(({ verdict }) => verdict !== "want").flatMap(({ row }) => shelf.editions[row]!));
  return { feel: taste.feel, of: (row) => (shelf.editions[row]!.some((name) => played.has(name)) ? null : place[row]!) };
}

async function portraitOf(sql: Database, taste: Taste, strands: Strand[]): Promise<Portrait> {
  const { feel: { prints }, loved, known, waiting, leanings } = taste;
  const kinds = strands.map(({ rows, traits }) => ({
    rows: rows.slice(0, MOST_SHOWN_FOR_A_KIND), words: traits.flatMap(({ column, much }) => wordFor(taste, column, much)).slice(0, WORDS_FOR_A_KIND),
  }));
  const together = new Set(strands.flatMap(({ rows }) => rows));
  const alone = loved.filter((row) => !together.has(row)).slice(-MOST_SHOWN_FOR_A_KIND);
  const cards = await readCards(sql, [...kinds.flatMap(({ rows }) => rows), ...alone].map((row) => prints.gameIds[row]!));
  const small = (rows: number[]) => rows.flatMap((row) => smallOf(cards.get(prints.gameIds[row]!)));
  return {
    kinds: kinds.map(({ rows, words }) => ({ words, games: small(rows) })), alone: small(alone),
    against: againstOf(taste).flatMap((column) => wordFor(taste, column, 0.5)),
    corrected: [...leanings].flatMap(([column, leaning]) => wordFor(taste, column, 0.5).map((word) => ({ ...word, leaning }))),
    loved: loved.length, counted: known.length, waiting: waiting.length,
  };
}

const smallOf = (card: GameCard | undefined): SmallGame[] => (card ? [{ id: card.id, name: card.name, slug: card.slug, coverImageId: card.coverImageId }] : []);

/** Scores always have a word, if only their label. A choice without one would read like a label from a form. */
function wordFor({ feel: { prints } }: Taste, column: number, much: number): TasteWord[] {
  const { address, label, kind } = prints.aspects[column]!;
  const text = WORDS.get(address)?.text ?? (kind === "score" ? label.toLowerCase() : null);
  return text === null ? [] : [{ key: address, text, much }];
}

const withoutWord = (taste: Taste) => taste.feel.prints.aspects.flatMap((_, column) => (wordFor(taste, column, 0).length === 0 ? [column] : []));

function whyOf(taste: Taste, { like, shared, but }: ReturnType<typeof reasonsFor>, cards: Map<number, GameCard>): Why {
  const card = (row: number) => cards.get(taste.feel.prints.gameIds[row]!);
  const name = (row: number) => card(row)?.name;
  const word = (column: number) => wordFor(taste, column, 0)[0]?.text;
  return {
    like: like.flatMap((row) => smallOf(card(row))),
    shared: shared.flatMap((column) => word(column) ?? []),
    but: but.flatMap(({ column, like: other }) => {
      const text = word(column);
      return text ? [{ word: text, like: other === null ? null : (name(other) ?? null) }] : [];
    }),
  };
}

/** The games of a list, such as those that somebody wants to play, in its order. */
export async function cardsOf(sql: Database, ids: number[]): Promise<GameCard[]> {
  const cards = await readCards(sql, ids);
  return ids.flatMap((id) => cards.get(id) ?? []);
}

/** Whether there is anything to compare games by. A catalog without fingerprints has no taste to learn. */
export const canLearn = async (sql: Database) => (await readFeel(sql)) !== null;
