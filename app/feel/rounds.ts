import { type Side, withSide } from "../../core/catalog/query.ts";

/** One riddle: a deck of games that was shuffled once, and how far somebody is in it. So no game comes twice in a deck. */
export interface Round {
  deck: string;
  /** From 1 on. */
  number: number;
}

const ROUND = /^([a-z0-9]{6})-([1-9]\d{0,2})$/;

export function readRound(params: URLSearchParams): Round | null {
  const [, deck, number] = ROUND.exec(params.get("round") ?? "") ?? [];
  return deck && number ? { deck, number: Number(number) } : null;
}

export const newDeck = (): Round => ({ deck: Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, "0"), number: 1 });

const nameOf = ({ deck, number }: Round) => `${deck}-${number}`;

/** The address of a round says nothing about its game. Without one, it leads to a new deck. */
export const guessPath = (side: Side, round?: Round): string => withSide(round ? `/which-game?round=${nameOf(round)}` : "/which-game", side);

/** How far somebody is in a round. */
export interface Play {
  /** The places of the cards that lie face up, in the order in which they were turned over. */
  up: number[];
  /** The wrong games that they tried. */
  wrong: number[];
  isFound: boolean;
}

export const START: Play = { up: [0], wrong: [], isFound: false };

/** Turns over the card at a place, or the first one that still lies face down. */
export function turnOver(play: Play, count: number, place = Array.from({ length: count }, (_, index) => index).find((index) => !play.up.includes(index))): Play {
  return place === undefined || play.up.includes(place) || play.isFound ? play : { ...play, up: [...play.up, place] };
}

/** A wrong guess costs a card. */
export function guess(play: Play, count: number, id: number, answer: number): Play {
  if (play.isFound || play.wrong.includes(id)) return play;
  return id === answer ? { ...play, isFound: true } : { ...turnOver(play, count), wrong: [...play.wrong, id] };
}

/*
 * A round stays in its tab, so that "back" finds it again, and the best result
 * in the browser. Nothing of both is ever sent.
 */
const ROUNDS = "goodplay.rounds";
const BEST = "goodplay.fewest-cards";
/** Whoever goes back further than this begins a round anew. */
const KEPT = 20;

type Kept = [round: string, play: Play][];

function keptRounds(): Kept {
  try {
    return JSON.parse(sessionStorage.getItem(ROUNDS) ?? "[]") as Kept;
  } catch {
    // Without a storage, a round lasts as long as its page.
    return [];
  }
}

export const readPlay = (round: Round): Play | null => keptRounds().find(([name]) => name === nameOf(round))?.[1] ?? null;

export function keepPlay(round: Round, play: Play): void {
  const rounds = [[nameOf(round), play], ...keptRounds().filter(([name]) => name !== nameOf(round))].slice(0, KEPT);
  try {
    sessionStorage.setItem(ROUNDS, JSON.stringify(rounds));
  } catch {
    // The same.
  }
}

/** The fewest cards that somebody needed before, or null. Then it notes these. */
export function noteResult(cards: number): number | null {
  try {
    const before = Number(localStorage.getItem(BEST)) || null;
    if (before === null || cards < before) localStorage.setItem(BEST, String(cards));
    return before;
  } catch {
    return null;
  }
}
