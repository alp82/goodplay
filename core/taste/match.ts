import { tellShared } from "../feel/shared.ts";
import { PLENTY } from "./space.ts";
import { canPutOff } from "./strands.ts";
import type { Taste } from "./taste.ts";
import { ENOUGH_LOVED } from "./verdicts.ts";

/**
 * How well one game fits, in words and never as a number: a number beside the
 * score of critics and players would look like another score.
 *
 * - made: hardly any game fits better
 * - yours: one of their kind of games
 * - worth: more for them than most games
 * - open: could go either way
 * - hardly: like what wasn't for them, or nothing like what they love
 * - unknown: they said nothing about games like it
 */
export type Level = "made" | "yours" | "worth" | "open" | "hardly" | "unknown";

/**
 * From which share of all games on a level begins. Measured with games that
 * were hidden from the invented players: of those that were made for them they
 * liked 96%, of their kind 81%, of those worth a look 52%, of the open ones
 * 38%, and of the last ones 24%.
 */
const LEVELS: [Level, from: number][] = [["made", 0.98], ["yours", 0.9], ["worth", 0.8], ["open", 0.5], ["hardly", 0]];
/** Above this doubt, the order of a loved game and one that wasn't for them is a coin toss. */
const TOO_LITTLE_KNOWN = 0.97;
/** With so few loved games nobody can be sure that a game is made for somebody. */
const LOVED_FOR_MADE = 5;

/** The share of all games that fit less than this one, from 0 to 1. Games that somebody talked about don't count. */
export function placeOf({ value, known }: Taste, row: number): number {
  const said = new Set(known.map((one) => one.row));
  let [less, all] = [0, 0];
  for (let other = 0; other < value.length; other += 1) {
    if (other === row || said.has(other)) continue;
    all += 1;
    if (value[other]! < value[row]!) less += 1;
  }
  return all === 0 ? 0 : less / all;
}

/** Null while too little is known about somebody to say anything. */
export function levelOf(taste: Taste, row: number, place = placeOf(taste, row)): Level | null {
  if (taste.loved.length < ENOUGH_LOVED) return null;
  const level = LEVELS.find(([, from]) => place >= from)![0];
  if (level === "made") return taste.loved.length < LOVED_FOR_MADE ? "yours" : "made";
  return level !== "yours" && taste.fit.doubt(row) > TOO_LITTLE_KNOWN ? "unknown" : level;
}

/** Why a game fits, and what may not. Games by their row and traits by their column. */
export interface Reasons {
  /** The loved games that speak for it, the most like it first. */
  like: number[];
  /** What it has in common with them. */
  shared: number[];
  /** What this game has a lot of and may not please, and the game that wasn't for them and has it too. */
  but: { column: number; like: number | null }[];
}

const MOST_LIKE = 3;
/** A game speaks for another one when it does at least so much of what the first one does. */
const SPEAKS = 0.55;
/** Less than this is no reason. */
const LEAST_PULL = 0.04;
const MOST_SHARED = 3;
const MOST_BUT = 2;
/** From the first on a game is about something, and below the second there is hardly any. */
const [ABOUT, HARDLY] = [7.5, 3.5];
/** So far a game that wasn't for somebody has to pull another one down to be worth a warning. */
const WARNS = -0.06;

/** `against` is what puts somebody off, and `unnamed` are traits that a page has no word for. Both by column. */
export function reasonsFor(taste: Taste, against: number[], row: number, unnamed: number[] = []): Reasons {
  const { feel, fit, leanings } = taste;
  const pulls = fit.pulls(row).filter((one) => one.row !== row);
  const loved = pulls.filter(({ verdict, by }) => verdict === "loved" && by > LEAST_PULL);
  const like = loved.filter(({ by }) => by >= SPEAKS * loved[0]!.by).slice(0, MOST_LIKE).map((one) => one.row);
  const without = [...unnamed, ...[...leanings].flatMap(([column, leaning]) => (leaning === "for" ? [] : [column]))];
  return { like, shared: tellShared(feel, like, row, { count: MOST_SHARED, without }), but: warnings(taste, against, row, pulls, like) };
}

function warnings({ feel: { prints, likeness }, leanings }: Taste, against: number[], row: number, pulls: { row: number; verdict: string; by: number }[], like: number[]): Reasons["but"] {
  const much = (of: number, column: number) => prints.value(of, column) ?? 0;
  const corrected = [...leanings].flatMap(([column, leaning]) => (leaning === "against" ? [column] : []));
  // What somebody said themselves counts sooner than what only seems so.
  const plain = [...corrected.filter((column) => much(row, column) >= PLENTY), ...against.filter((column) => much(row, column) >= ABOUT && like.every((one) => much(one, column) < PLENTY))];
  const disliked = pulls.filter(({ verdict }) => verdict === "no");
  const but = plain.map((column) => ({ column, like: disliked.find((one) => much(one.row, column) >= PLENTY)?.row ?? null }));
  // What this game shares with one that wasn't for them, and with none of those that speak for it.
  for (const { row: other, by } of disliked) {
    if (by > WARNS) break;
    const [most] = prints.aspects
      // Few traits get past the first question, which is also the quickest.
      .flatMap((_, column) => (much(row, column) >= ABOUT && much(other, column) >= ABOUT && canPutOff(prints, column) && !leanings.has(column)
        && !but.some((one) => one.column === column) && like.every((one) => much(one, column) <= HARDLY) ? [column] : []))
      .toSorted((a, b) => likeness.standsOut(row, b) - likeness.standsOut(row, a));
    if (most !== undefined) but.push({ column: most, like: other });
  }
  return but.slice(0, MOST_BUT);
}
