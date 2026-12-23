/** How many cards fly off the deck before one stays. */
export const PASSING = 7;
/** So many wait in sight behind the card on top. */
export const WAITING = 2;
/** With fewer to fly past, the same ones would come round too often. */
const ENOUGH_READY = 3;

type Card = { id: number };
type Random = () => number;

function shuffled<T>(cards: readonly T[], random: Random): T[] {
  const deck = [...cards];
  for (let last = deck.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [deck[last], deck[other]] = [deck[other]!, deck[last]!];
  }
  return deck;
}

/** Everything once more in a new order. What was just seen comes late, or on a small wall at least not next. */
function another<T extends Card>(games: readonly T[], seen: readonly T[], random: Random): T[] {
  const deck = shuffled(games, random);
  const recent = new Set(seen.slice(-Math.min(WAITING + 1, games.length - 1)).map((card) => card.id));
  return [...deck.filter((card) => !recent.has(card.id)), ...deck.filter((card) => recent.has(card.id)).sort((a, b) => place(seen, a) - place(seen, b))];
}

const place = (cards: readonly Card[], card: Card) => cards.findLastIndex((other) => other.id === card.id);

/**
 * A new deck of a wall's games: some cards that only fly past, then every game
 * once. Any game can be the pick, but not the one that was it before. The
 * cards that fly past are ones whose picture has arrived. While a slow line
 * has brought too few of them, none do, and the pick is dealt at once.
 */
export function newDeck<T extends Card>(games: readonly T[], { last, isReady = () => true, random = Math.random }: { last?: T; isReady?: (card: T) => boolean; random?: Random } = {}): { cards: T[]; passing: number } {
  const picks = another(games, last ? [last] : [], random);
  const ready = shuffled(games.filter(isReady), random);
  if (ready.length < Math.min(ENOUGH_READY, games.length)) return { cards: picks, passing: 0 };
  // Those that come right after fly past only when there is nothing else.
  const near = new Set(picks.slice(0, WAITING + 1).map((card) => card.id));
  const others = ready.filter((card) => !near.has(card.id));
  const from = others.length > 1 ? others : ready;
  const passing: T[] = [];
  // From the last one backwards, so that no card follows itself.
  for (let index = 0; passing.length < PASSING; index++) {
    const card = from[index % from.length]!;
    if (card.id !== (passing[0] ?? picks[0]!).id) passing.unshift(card);
  }
  return { cards: [...passing, ...picks], passing: PASSING };
}

/** The deck never runs out: it gets another round of cards below before the last ones come into sight. */
export function refill<T extends Card>(deck: T[], at: number, games: readonly T[], random: Random = Math.random): T[] {
  return at + WAITING + 2 < deck.length ? deck : [...deck, ...another(games, deck, random)];
}
