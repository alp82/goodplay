/** What two games can have in common. */
export type TraitKind = "series" | "franchise" | "developer" | "keyword" | "theme" | "genre" | "perspective";

export interface Trait {
  kind: TraitKind;
  id: number;
}

export interface SimilarityGame {
  id: number;
  traits: Trait[];
  /** Games that IGDB calls similar to this one. */
  neighbours: number[];
  /** Other versions of this game, such as its remaster or a bundle with it. They are never suggested. */
  versions: number[];
  platforms: number[];
  year: number | null;
  popularity: number;
  erotic: boolean;
  /** False for games that can't be played, such as cancelled ones. They get suggestions but are none. */
  suggestable: boolean;
}

export type Reason =
  | { kind: TraitKind; id: number }
  /** IGDB lists the two as similar. */
  | { kind: "neighbour" }
  /** Nothing else is known that they share. */
  | { kind: "platform"; id: number; year: number | null };

export interface SimilarGame {
  id: number;
  reasons: Reason[];
}

export interface SimilarityOptions {
  count: number;
  /** Results that may come from one series or franchise. */
  perSeries: number;
}

const DEFAULTS: SimilarityOptions = { count: 12, perSeries: 2 };

/** How telling a shared trait is, before its rarity. */
const KIND_WEIGHT: Record<TraitKind, number> = {
  series: 1,
  franchise: 0.8,
  keyword: 1,
  theme: 1.3,
  genre: 1.6,
  perspective: 0.8,
  developer: 0.7,
};

/** A trait that this few games share is as telling as a trait gets. */
const RAREST = 5;
/** Per trait only this many games are looked at, the best known first. */
const LONGEST_LIST = 1000;
/** Candidates that are compared in full. */
const SHORTLIST = 150;
const NEIGHBOUR_BONUS = 0.25;
const REVERSE_NEIGHBOUR_BONUS = 0.12;
const POPULARITY_BONUS = 0.08;
const MAX_REASONS = 3;
/** A trait that fewer games than this share of the catalog have, such as "cheetah", explains little to a reader. */
const OBSCURE = 1 / 10_000;
/** With fewer results than this the list is filled with games for the same platform from the same years. */
const ENOUGH_RESULTS = 6;
const YEARS_PER_ERA = 5;
/** Per platform and era only the best known games are worth filling a list with. */
const LONGEST_ERA = 100;

/**
 * Finds similar games by their shared traits. Rare traits weigh more than
 * common ones: two games about falconry are closer than two adventures.
 */
export class SimilarityIndex {
  readonly #games: SimilarityGame[];
  readonly #positions = new Map<number, number>();
  readonly #traitIds = new Map<string, number>();
  readonly #traits: Trait[] = [];
  /** Per trait the games that have it, best known first. */
  readonly #holders: number[][] = [];
  readonly #weights: Float64Array;
  /** Per game its traits, and the length of its trait vector. */
  readonly #gameTraits: Int32Array[];
  readonly #lengths: Float64Array;
  readonly #neighbourOf = new Map<number, number[]>();
  readonly #eras = new Map<string, number[]>();
  readonly #popularity: Float64Array;
  readonly #scores: Float64Array;

  constructor(games: SimilarityGame[]) {
    this.#games = games.toSorted((a, b) => b.popularity - a.popularity || a.id - b.id);
    this.#games.forEach((game, position) => this.#positions.set(game.id, position));
    this.#gameTraits = this.#games.map((game, position) => this.#indexTraits(game, position));
    this.#weights = Float64Array.from(this.#traits, (trait, index) => {
      const holders = Math.max(this.#holders[index]!.length, RAREST);
      return KIND_WEIGHT[trait.kind] * Math.log(1 + this.#games.length / holders);
    });
    this.#lengths = Float64Array.from(this.#gameTraits, (traits) =>
      Math.sqrt(traits.reduce((sum, trait) => sum + this.#weights[trait]! ** 2, 0)),
    );
    const mostPopular = Math.log1p(this.#games[0]?.popularity ?? 0) || 1;
    this.#popularity = Float64Array.from(this.#games, (game) => Math.log1p(game.popularity) / mostPopular);
    this.#scores = new Float64Array(this.#games.length);
    this.#games.forEach((game, position) => {
      for (const neighbour of game.neighbours) push(this.#neighbourOf, neighbour, position);
      for (const platform of game.platforms) {
        push(this.#eras, eraKey(platform, game.year), position, LONGEST_ERA);
        if (game.year !== null) push(this.#eras, eraKey(platform, null), position, LONGEST_ERA);
      }
    });
  }

  similarTo(gameId: number, options: Partial<SimilarityOptions> = {}): SimilarGame[] {
    const { count, perSeries } = { ...DEFAULTS, ...options };
    const position = this.#positions.get(gameId);
    if (position === undefined) return [];
    const game = this.#games[position]!;
    const picked = new Picker(game, perSeries);
    for (const candidate of this.#rank(position)) {
      if (picked.results.length >= count) break;
      const other = this.#games[candidate]!;
      if (picked.accepts(other)) picked.add(other, this.#reasons(position, candidate));
    }
    this.#fillFromEra(game, picked, Math.min(ENOUGH_RESULTS, count));
    return picked.results;
  }

  #indexTraits(game: SimilarityGame, position: number): Int32Array {
    const indexes = new Set<number>();
    for (const trait of game.traits) {
      const key = `${trait.kind}:${trait.id}`;
      let index = this.#traitIds.get(key);
      if (index === undefined) {
        index = this.#traits.push(trait) - 1;
        this.#traitIds.set(key, index);
        this.#holders.push([]);
      }
      if (indexes.has(index)) continue;
      indexes.add(index);
      this.#holders[index]!.push(position);
    }
    return Int32Array.from(indexes);
  }

  /** Candidates from best to worst. Long lists are cut first, then the most promising are compared in full. */
  #rank(position: number): number[] {
    const scores = this.#scores;
    const touched: number[] = [];
    const touch = (candidate: number, score: number) => {
      if (scores[candidate] === 0) touched.push(candidate);
      scores[candidate]! += score;
    };
    for (const trait of this.#gameTraits[position]!) {
      const holders = this.#holders[trait]!;
      const weight = this.#weights[trait]! ** 2;
      for (let i = 0; i < Math.min(holders.length, LONGEST_LIST); i += 1) touch(holders[i]!, weight);
    }
    // Long trait vectors match more by chance, so the first look takes their length into account too.
    for (const candidate of touched) scores[candidate]! /= this.#lengths[candidate]!;
    const ownLength = this.#lengths[position]! || 1;
    for (const neighbour of this.#neighbours(position)) touch(neighbour, NEIGHBOUR_BONUS * ownLength);
    for (const neighbour of this.#neighbourOf.get(this.#games[position]!.id) ?? []) {
      touch(neighbour, REVERSE_NEIGHBOUR_BONUS * ownLength);
    }
    const shortlist = best(touched.filter((candidate) => candidate !== position), scores, SHORTLIST);
    for (const candidate of touched) scores[candidate] = 0;

    return shortlist
      .map((candidate) => ({ candidate, score: this.#compare(position, candidate) }))
      .toSorted((a, b) => b.score - a.score || a.candidate - b.candidate)
      .map(({ candidate }) => candidate);
  }

  #neighbours(position: number): number[] {
    return this.#games[position]!.neighbours.flatMap((id) => this.#positions.get(id) ?? []);
  }

  #compare(a: number, b: number): number {
    const lengths = this.#lengths[a]! * this.#lengths[b]!;
    let shared = 0;
    if (lengths > 0) {
      const other = this.#gameTraits[b]!;
      for (const trait of this.#gameTraits[a]!) {
        if (other.includes(trait)) shared += this.#weights[trait]! ** 2;
      }
    }
    return (
      (lengths > 0 ? shared / lengths : 0) +
      (this.#games[a]!.neighbours.includes(this.#games[b]!.id) ? NEIGHBOUR_BONUS : 0) +
      (this.#games[b]!.neighbours.includes(this.#games[a]!.id) ? REVERSE_NEIGHBOUR_BONUS : 0) +
      this.#popularity[b]! * POPULARITY_BONUS
    );
  }

  /** The series first, because it explains the most, then what weighs most without being obscure. */
  #reasons(position: number, candidate: number): Reason[] {
    const other = this.#gameTraits[candidate]!;
    const shared = [...this.#gameTraits[position]!]
      .filter((trait) => other.includes(trait))
      .toSorted((a, b) => Number(this.#isObscure(a)) - Number(this.#isObscure(b)) || this.#weights[b]! - this.#weights[a]!)
      .map((trait) => this.#traits[trait]!);
    // A franchise usually repeats the name of the series, and a second studio adds nothing.
    const series = shared.find((trait) => trait.kind === "series") ?? shared.find((trait) => trait.kind === "franchise");
    const developer = shared.find((trait) => trait.kind === "developer");
    const rest = shared.filter(
      (trait) => trait === developer || !["series", "franchise", "developer"].includes(trait.kind),
    );
    const reasons = [...(series ? [series] : []), ...rest].slice(0, MAX_REASONS);
    return reasons.length > 0 ? reasons : [{ kind: "neighbour" }];
  }

  #isObscure(trait: number): boolean {
    return this.#traits[trait]!.kind === "keyword" && this.#holders[trait]!.length < this.#games.length * OBSCURE;
  }

  #fillFromEra(game: SimilarityGame, picked: Picker, count: number): void {
    for (const platform of game.platforms) {
      for (const candidate of this.#eras.get(eraKey(platform, game.year)) ?? []) {
        if (picked.results.length >= count) return;
        const other = this.#games[candidate]!;
        if (picked.accepts(other)) picked.add(other, [{ kind: "platform", id: platform, year: other.year }]);
      }
    }
  }
}

/** Takes candidates in order and keeps out what would make the list useless. */
class Picker {
  readonly results: SimilarGame[] = [];
  readonly #game: SimilarityGame;
  readonly #perSeries: number;
  readonly #excluded: Set<number>;
  readonly #fromSeries = new Map<string, number>();

  constructor(game: SimilarityGame, perSeries: number) {
    this.#game = game;
    this.#perSeries = perSeries;
    this.#excluded = new Set([game.id, ...game.versions]);
  }

  accepts(other: SimilarityGame): boolean {
    if (!other.suggestable || this.#excluded.has(other.id)) return false;
    if (other.versions.includes(this.#game.id)) return false;
    if (other.erotic && !this.#game.erotic) return false;
    return seriesOf(other).every((series) => (this.#fromSeries.get(series) ?? 0) < this.#perSeries);
  }

  add(other: SimilarityGame, reasons: Reason[]): void {
    this.results.push({ id: other.id, reasons });
    for (const series of seriesOf(other)) this.#fromSeries.set(series, (this.#fromSeries.get(series) ?? 0) + 1);
    // One version of a game is enough.
    for (const id of [other.id, ...other.versions]) this.#excluded.add(id);
  }
}

function seriesOf(game: SimilarityGame): string[] {
  return game.traits
    .filter((trait) => trait.kind === "series" || trait.kind === "franchise")
    .map((trait) => `${trait.kind}:${trait.id}`);
}

function eraKey(platform: number, year: number | null): string {
  return `${platform}:${year === null ? "any" : Math.floor(year / YEARS_PER_ERA)}`;
}

function push<K>(lists: Map<K, number[]>, key: K, value: number, longest = Infinity): void {
  const list = lists.get(key);
  if (!list) lists.set(key, [value]);
  else if (list.length < longest) list.push(value);
}

/**
 * The `count` highest scored candidates, in no particular order. Many games
 * tie when only a common genre is known, and then the best known ones win.
 * A heap keeps this fast: most candidates only meet its lowest entry.
 */
function best(candidates: number[], scores: Float64Array, count: number): number[] {
  const worse = (a: number, b: number) => scores[a]! < scores[b]! || (scores[a] === scores[b] && a > b);
  const heap: number[] = [];
  for (const candidate of candidates) {
    if (heap.length < count) {
      let child = heap.push(candidate) - 1;
      while (child > 0) {
        const parent = (child - 1) >> 1;
        if (!worse(heap[child]!, heap[parent]!)) break;
        [heap[child], heap[parent]] = [heap[parent]!, heap[child]!];
        child = parent;
      }
    } else if (worse(heap[0]!, candidate)) {
      heap[0] = candidate;
      let parent = 0;
      for (;;) {
        const left = parent * 2 + 1;
        const right = left + 1;
        let lowest = parent;
        if (left < count && worse(heap[left]!, heap[lowest]!)) lowest = left;
        if (right < count && worse(heap[right]!, heap[lowest]!)) lowest = right;
        if (lowest === parent) break;
        [heap[parent], heap[lowest]] = [heap[lowest]!, heap[parent]!];
        parent = lowest;
      }
    }
  }
  return heap;
}
