import type { GameCard } from "../../core/catalog/search.ts";

/**
 * The covers that lie on the table at the start, and those that come next.
 * Plain TypeScript, so that it can be tested without a page.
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
}

export const EMPTY_TABLE: Table = { places: [], deck: [], passed: [], taken: [] };
export const tableOf = (games: GameCard[], seats: number): Table => ({ ...EMPTY_TABLE, places: games.slice(0, seats), deck: games.slice(seats) });

/** Fills the seats of games that somebody has said something about, and leaves all others where they are. */
export function settle(table: Table, known: ReadonlySet<number>, seats: number): Table {
  const places = Array.from({ length: seats }, (_, at) => table.places[at] ?? null);
  // On a smaller screen some go back to where they came from.
  const deck = [...table.places.slice(seats).flatMap((game) => game ?? []), ...table.deck];
  const taken: Table["taken"] = [];
  for (const one of table.taken) {
    if (known.has(one.game.id)) taken.push(one);
    else if (one.at < seats && !places.some((game) => game?.id === one.game.id)) {
      const instead = places[one.at];
      if (instead) deck.unshift(instead);
      places[one.at] = one.game;
    }
  }
  for (const [at, game] of places.entries()) {
    if (game && !known.has(game.id)) continue;
    if (game) taken.push({ game, at });
    places[at] = nextOf(deck, known, places);
  }
  return { ...table, places, deck, taken };
}

/** Puts new games on the table. Those that lie there now are passed. */
export function dealAnew(table: Table, known: ReadonlySet<number>): Table {
  const passed = [...table.passed, ...table.places.flatMap((game) => (game ? [game.id] : []))];
  return settle({ places: [], deck: table.deck, passed, taken: [] }, known, table.places.length);
}

function nextOf(deck: GameCard[], known: ReadonlySet<number>, places: (GameCard | null)[]): GameCard | null {
  for (;;) {
    const next = deck.shift();
    if (!next) return null;
    if (!known.has(next.id) && !places.some((game) => game?.id === next.id)) return next;
  }
}

/** Whether both show the same, so that nothing has to be drawn again. */
export const isSame = (one: Table, other: Table) =>
  one.places.length === other.places.length && one.places.every((game, at) => game?.id === other.places[at]?.id) &&
  one.passed.length === other.passed.length && one.taken.length === other.taken.length &&
  one.deck.length === other.deck.length && one.deck.every((game, at) => game.id === other.deck[at]!.id);
