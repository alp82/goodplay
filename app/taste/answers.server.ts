import { setImmediate } from "node:timers/promises";
import { readCatalogQuery } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import type { Database } from "../../core/db/client.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { type OwnFit, readAllowed, readCards } from "../../core/feel/search.ts";
import { askNext } from "../../core/taste/ask.ts";
import { type Level, levelOf, placeOf, reasonsFor } from "../../core/taste/match.ts";
import { againstOf, placesOf, type Strand, strandsOf } from "../../core/taste/strands.ts";
import { readTaste, rowsOf, type Taste } from "../../core/taste/taste.ts";
import { ENOUGH_LOVED, type Leaning, type TasteForm } from "../../core/taste/verdicts.ts";
import { type Place, strandOf, wallFor } from "../../core/taste/wall.ts";
import { type Among, ANY_GAME } from "../feel/query.ts";
import { WORDS } from "../feel/words.ts";

/**
 * What the pages get about somebody's taste. They send along what the browser
 * keeps, all of this is worked out from it, and nothing of it stays here.
 */

/** A trait in a word that fits into a sentence. */
export interface TasteWord {
  key: string;
  text: string;
  /** They said that this word is not about them. It is still there, so that they can change their mind. */
  out: boolean;
}

export type SmallGame = Pick<GameCard, "id" | "name" | "slug" | "coverImageId">;

export interface Portrait {
  /** The kinds of games that they love, the one with the most games first. Its first word says the most about it. */
  kinds: { words: TasteWord[]; games: SmallGame[]; /** How many loved games are of this kind. `games` has only some when there are many. */ loved: number }[];
  /** Loved games that go with none of the others. */
  alone: SmallGame[];
  /** What seems to put them off. */
  against: TasteWord[];
  /** So many loved games count. One that nobody has described yet doesn't. */
  loved: number;
}

export interface OwnGame extends GameCard {
  /** It could go either way. Where a filter leaves few games, these hang below all others. */
  unsure: boolean;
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
/** So many games that fit hang for each that is a surprise. */
const SURE_FOR_A_SURPRISE = 5;

interface Wanted {
  among: Among;
  /** Keeps the wall to one kind of the games they love. */
  kind: number | null;
  signal?: AbortSignal;
}

/** Somebody's portrait and the games for them. */
export async function gamesFor(sql: Database, form: TasteForm, { among, kind, signal }: Wanted): Promise<{ portrait: Portrait; games: OwnGame[]; searched: number } | null> {
  const taste = await readTaste(sql, form, signal);
  if (!taste) return null;
  const strands = strandsOf(taste);
  const allowed = await allowedIn(sql, taste, among);
  const only = kind === null ? undefined : strands[kind];
  const places = taste.loved.length < ENOUGH_LOVED ? [] : wallFor(taste, only ? [only] : strands, (row) => allowed.has(row) && (!only || strandOf(taste, strands, row) === kind)).slice(0, MOST_ON_A_WALL);
  const [portrait, games] = await Promise.all([portraitOf(sql, taste, strands), dress(sql, taste, places, { shown: (row) => allowed.get(row)!.id, signal })]);
  return { portrait, games, searched: allowed.size };
}

const allowedIn = (sql: Database, { feel }: Taste, among: Among) => readAllowed(sql, feel, { ...readCatalogQuery(new URLSearchParams()), ...among, page: 1, like: [], more: [], less: [], never: [] });

/** The cards of these games and why each fits. Without those whose own page would say that it is probably not for them. */
async function dress(sql: Database, taste: Taste, places: Place[], { shown, signal }: { shown: (row: number) => number; signal?: AbortSignal | undefined }): Promise<OwnGame[]> {
  const against = againstOf(taste);
  const unnamed = withoutWord(taste);
  const dressed: { row: number; longShot: boolean; unsure: boolean; reasons: ReturnType<typeof reasonsFor> }[] = [];
  let [sure, surprises] = [0, 0];
  for (const place of places) {
    const level = levelOf(taste, place.row);
    // Among games that all could go either way, one that is unlike the others is no surprise.
    const longShot = place.longShot && sure >= (surprises + 1) * SURE_FOR_A_SURPRISE;
    const unsure = !longShot && (level === "open" || level === "unknown");
    if (longShot) surprises += 1;
    else if (!unsure && level !== "hardly") sure += 1;
    if (longShot || level !== "hardly") dressed.push({ row: place.row, longShot, unsure, reasons: reasonsFor(taste, against, place.row, unnamed) });
    // All of them together take a while, and whoever asked may have left.
    await setImmediate();
    signal?.throwIfAborted();
  }
  const { gameIds } = taste.feel.prints;
  const named = dressed.flatMap(({ reasons: { like, but } }) => [...like, ...but.flatMap((one) => one.like ?? [])]).map((row) => gameIds[row]!);
  const cards = await readCards(sql, [...new Set([...dressed.map(({ row }) => shown(row)), ...named])]);
  return dressed.flatMap(({ row, longShot, unsure, reasons }) => {
    const card = cards.get(shown(row));
    return card ? [{ ...card, unsure, longShot, why: whyOf(taste, reasons, cards) }] : [];
  });
}

interface Asked {
  /** Which games to ask about next. */
  games: GameCard[];
  /** Pages from before the row of games for somebody read this one. It is null for those that ask for a deal. */
  portrait: Portrait | null;
  deal: Deal | null;
}

/** So many loved games stand on the shelf at the start, at most. */
const ON_THE_SHELF = 24;

/** What the start shows of somebody's taste while they are still at it. */
export interface Deal {
  /** What fits them best and doesn't lie on the table. Empty while too little is known. */
  games: GameCard[];
  /** The last games that they loved. */
  loved: SmallGame[];
}

interface Asking {
  table: number[];
  passed: number[];
  count: number;
  /** So many games for them come along. Null asks for the portrait instead. */
  deal: number | null;
}

/** Which games to ask about next, and what is known so far. */
export async function gamesToAsk(sql: Database, form: TasteForm, { table, passed, count, deal }: Asking, signal?: AbortSignal): Promise<Asked> {
  const taste = await readTaste(sql, form, signal);
  if (!taste) return { games: [], portrait: null, deal: null };
  const rows = await rowsOf(sql, taste.feel, [...table, ...passed]);
  const known = (ids: number[]) => ids.flatMap((id) => rows.get(id) ?? []);
  const next = askNext(taste, { table: known(table), passed: known(passed), count }).map((row) => taste.feel.prints.gameIds[row]!);
  if (deal === null) return { games: await cardsOf(sql, next), portrait: await portraitOf(sql, taste, strandsOf(taste)), deal: null };
  const best = await bestFor(sql, taste, deal, new Set(known(table)));
  const loved = form.games.filter(({ verdict }) => verdict === "loved").slice(-ON_THE_SHELF).map(({ id }) => id);
  const cards = await readCards(sql, [...new Set([...next, ...best, ...loved])]);
  const those = (ids: number[]) => ids.flatMap((id) => cards.get(id) ?? []);
  return { games: those(next), portrait: null, deal: { games: those(best), loved: loved.flatMap((id) => smallOf(cards.get(id))) } };
}

/** The first games of somebody's wall without its surprises, those that could go either way last. Working out why each fits would take longer than all the rest. */
async function bestFor(sql: Database, taste: Taste, count: number, without: ReadonlySet<number>): Promise<number[]> {
  if (taste.loved.length < ENOUGH_LOVED) return [];
  const allowed = await allowedIn(sql, taste, ANY_GAME);
  const best = wallFor(taste, strandsOf(taste), (row) => allowed.has(row) && !without.has(row), count * 2)
    .map((place) => ({ ...place, level: levelOf(taste, place.row) }))
    .filter(({ level, longShot }) => level !== "hardly" && !longShot);
  const isSure = ({ level }: (typeof best)[number]) => level !== "open" && level !== "unknown";
  return [...best.filter(isSure), ...best.filter((one) => !isSure(one))].slice(0, count).flatMap(({ row }) => allowed.get(row)?.id ?? []);
}

/** How well one game fits, for its own page. */
export async function matchFor(sql: Database, form: TasteForm, id: number, signal?: AbortSignal): Promise<OwnMatch | null> {
  const taste = await readTaste(sql, form, signal);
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
    yours: addresses([...having("for"), ...reasons.shared, ...strandsOf(taste).flatMap(({ traits }) => traits)]),
    off: addresses([...having("against"), ...reasons.but.map(({ column }) => column), ...against]),
  };
}

/** For finding by feel: how well each game fits, and which ones they know already. Null while too little is known. */
export async function ownFit(sql: Database, form: TasteForm, signal?: AbortSignal): Promise<OwnFit | null> {
  const taste = await readTaste(sql, form, signal);
  if (!taste || taste.loved.length < ENOUGH_LOVED) return null;
  const { value, known, shelf } = taste;
  const order = [...value.keys()].toSorted((a, b) => value[a]! - value[b]!);
  const place = new Float32Array(value.length);
  for (const [index, row] of order.entries()) place[row] = index / order.length;
  const played = new Set(known.filter(({ verdict }) => verdict !== "want").flatMap(({ row }) => shelf.editions[row]!));
  return { feel: taste.feel, of: (row) => (shelf.editions[row]!.some((name) => played.has(name)) ? null : place[row]!) };
}

async function portraitOf(sql: Database, taste: Taste, strands: Strand[]): Promise<Portrait> {
  const { feel: { prints }, loved, leanings } = taste;
  const having = (...some: Leaning[]) => [...leanings].flatMap(([column, leaning]) => (some.includes(leaning) ? [column] : []));
  const [out, love] = [placesOf(taste, strands, having("either")), placesOf(taste, strands, having("for"))];
  const wordsFor = (columns: number[]) => [...new Set(columns)].flatMap((column) => wordFor(taste, column));
  const kinds = strands.map(({ rows, traits }, index) => ({
    loved: rows.length, rows: rows.slice(0, MOST_SHOWN_FOR_A_KIND), words: [...wordsFor([...love.kinds[index]!, ...traits]).slice(0, WORDS_FOR_A_KIND), ...wordsFor(out.kinds[index]!)],
  }));
  const together = new Set(strands.flatMap(({ rows }) => rows));
  const alone = loved.filter((row) => !together.has(row)).slice(-MOST_SHOWN_FOR_A_KIND);
  const cards = await readCards(sql, [...kinds.flatMap(({ rows }) => rows), ...alone].map((row) => prints.gameIds[row]!));
  const small = (rows: number[]) => rows.flatMap((row) => smallOf(cards.get(prints.gameIds[row]!)));
  return {
    kinds: kinds.map(({ rows, ...kind }) => ({ ...kind, games: small(rows) })), alone: small(alone),
    against: wordsFor([...having("against"), ...againstOf(taste), ...out.against]),
    loved: loved.length,
  };
}

const smallOf = (card: GameCard | undefined): SmallGame[] => (card ? [{ id: card.id, name: card.name, slug: card.slug, coverImageId: card.coverImageId }] : []);

/** Scores always have a word, if only their label. A choice without one would read like a label from a form. */
function wordFor({ feel: { prints }, leanings }: Taste, column: number): TasteWord[] {
  const { address, label, kind } = prints.aspects[column]!;
  const text = WORDS.get(address)?.text ?? (kind === "score" ? label.toLowerCase() : null);
  return text === null ? [] : [{ key: address, text, out: leanings.get(column) === "either" }];
}

const withoutWord = (taste: Taste) => taste.feel.prints.aspects.flatMap((_, column) => (wordFor(taste, column).length === 0 ? [column] : []));

function whyOf(taste: Taste, { like, shared, but }: ReturnType<typeof reasonsFor>, cards: Map<number, GameCard>): Why {
  const card = (row: number) => cards.get(taste.feel.prints.gameIds[row]!);
  const name = (row: number) => card(row)?.name;
  const word = (column: number) => wordFor(taste, column)[0]?.text;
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
