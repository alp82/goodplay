import type { Aspect } from "./aspects.ts";
import type { Feel } from "./memory.ts";
import { traitOf } from "./weights.ts";
import { GRANTED, grantsOf, type Wish } from "./wishes.ts";

/** The groups that say what a game is about. The others say what it is like, such as cozy, hard or short. */
const ABOUT = new Set(["any", "kind", "play", "fight", "move", "make", "think", "people", "story", "lead", "theme", "world"]);
/** And these say who can play it at all: a child, four people, somebody who can't hear. */
const FOR_WHOM = new Set(["good_for.ages", "together.group", "asks.works_without"]);
/** How much of its fit a game loses without the thing that was wanted most. */
const MOST_LOST = 0.6;

/**
 * What a search is about is a must, and the rest says which of those games
 * come first. Whoever wants trains, snow and a calm evening gets no calm games
 * without trains. Of several things the rarest one is meant most: snow is in
 * many games, and trains are why somebody asks.
 */
export interface Musts {
  /** By column, how much of its fit a game loses without it, from 0 to 1. */
  needs: ReadonlyMap<number, number>;
  /** How much of its fit a game keeps, from 0 to 1. */
  keeps(row: number): number;
}

export function mustsOf(feel: Feel, { starts, wishes }: { starts: number[]; wishes: Wish[] }): Musts {
  const { prints, common } = feel;
  // A start game says what the search is about, and the wishes how it should differ.
  const things = starts.length > 0 ? [] : wishes.filter(({ turn, degree, column }) => turn === "more" && degree !== "little" && isThing(prints.aspects[column]));
  const rarity = ({ column }: Wish) => Math.log((prints.size + 1) / ((common.games[column] ?? 0) + 1));
  const rarest = Math.max(...things.map(rarity));
  const needOf = (wish: Wish) => (rarest > 0 ? (MOST_LOST * rarity(wish)) / rarest : 0);
  // Whether it is there, and not how much of it: that is for the order.
  const each = things.map((wish) => ({ need: needOf(wish), grant: grantsOf(feel, { ...wish, degree: null }) }));
  return { needs: new Map(things.map((wish) => [wish.column, needOf(wish)])), keeps: (row) => each.reduce((left, { need, grant }) => left * (1 - need * (1 - Math.min(1, grant(row) / GRANTED))), 1) };
}

const isThing = (aspect: Aspect | undefined) => aspect !== undefined && (ABOUT.has(aspect.group.key) || FOR_WHOM.has(traitOf(aspect.address)));
