import type { GameCard } from "../../core/catalog/search.ts";

/**
 * The covers that lie on the table at the start, and those that come next. The
 * row of games for somebody above it is one, too. Plain TypeScript, so that it
 * can be tested without a page.
 */
export interface Table {
  /** One for each seat. Null while the next game is still on its way. */
  places: (GameCard | null)[];
  /** The next ones, the most telling first. */
  deck: GameCard[];
  /** What was on the table and nobody said anything about. It doesn't come back. */
  passed: number[];
  /** Where a game lay before somebody said something about it, for when they take that back. */
  taken: { game: GameCard; at: number }[];
  /** The game that has just come back, because somebody took back what they said. */
  back: number | null;
}

export const EMPTY_TABLE: Table = { places: [], deck: [], passed: [], taken: [], back: null };
export const tableOf = (games: GameCard[], seats: number): Table => ({ ...EMPTY_TABLE, places: games.slice(0, seats), deck: games.slice(seats) });

const NOWHERE: ReadonlySet<number> = new Set();

/** Fills the seats of games that somebody has said something about, and leaves all others where they are. What lies elsewhere on the page isn't dealt a second time. */
export function settle(table: Table, known: ReadonlySet<number>, seats: number, elsewhere = NOWHERE): Table {
  const places = Array.from({ length: seats }, (_, at) => table.places[at] ?? null);
  // On a smaller screen some go back to where they came from.
  const deck = [...table.places.slice(seats).flatMap((game) => game ?? []), ...table.deck];
  const taken: Table["taken"] = [];
  let { back } = table;
  for (const one of table.taken) {
    if (known.has(one.game.id)) taken.push(one);
    else if (one.at < seats && !elsewhere.has(one.game.id) && !places.some((game) => game?.id === one.game.id)) {
      const instead = places[one.at];
      if (instead) deck.unshift(instead);
      places[one.at] = one.game;
      back = one.game.id;
    }
  }
  for (const [at, game] of places.entries()) {
    if (game && !known.has(game.id) && !elsewhere.has(game.id)) continue;
    if (game && known.has(game.id)) {
      taken.push({ game, at });
      back = null;
    }
    places[at] = nextOf(deck, known, places, elsewhere);
  }
  return { ...table, places, deck, taken, back };
}

/** A game may be so far from the best ones and still keep its place. Otherwise the one that has only just filled a seat would leave it again at once. */
const STAYS = 1;

interface Dealt {
  known: ReadonlySet<number>;
  seats: number;
  elsewhere: ReadonlySet<number>;
  /** These are under a hand right now. */
  held: ReadonlySet<number>;
}

/** Deals the games that fit somebody best by now. Those that still do keep their places. */
export function dealBest(table: Table, best: GameCard[], { known, seats, elsewhere, held }: Dealt): Table {
  const deck = best.filter(({ id }) => !known.has(id) && !elsewhere.has(id));
  const stays = new Set([...deck.slice(0, seats + STAYS).map(({ id }) => id), ...held, ...known, table.back]);
  return settle({ ...table, places: table.places.map((game) => (game && stays.has(game.id) ? game : null)), deck }, known, seats, elsewhere);
}

/** Puts new games on the table. Those that lie there now are passed. */
export function dealAnew(table: Table, known: ReadonlySet<number>, elsewhere = NOWHERE): Table {
  const passed = [...table.passed, ...table.places.flatMap((game) => (game ? [game.id] : []))];
  return settle({ ...EMPTY_TABLE, deck: table.deck, passed }, known, table.places.length, elsewhere);
}

function nextOf(deck: GameCard[], known: ReadonlySet<number>, places: (GameCard | null)[], elsewhere: ReadonlySet<number>): GameCard | null {
  for (;;) {
    const next = deck.shift();
    if (!next) return null;
    if (!known.has(next.id) && !elsewhere.has(next.id) && !places.some((game) => game?.id === next.id)) return next;
  }
}

/** Whether both show the same, so that nothing has to be drawn again. */
export const isSame = (one: Table, other: Table) =>
  one.places.length === other.places.length && one.places.every((game, at) => game?.id === other.places[at]?.id) &&
  one.passed.length === other.passed.length && one.taken.length === other.taken.length &&
  one.deck.length === other.deck.length && one.deck.every((game, at) => game.id === other.deck[at]!.id);
