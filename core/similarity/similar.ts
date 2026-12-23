import type { TermKind } from "./vocabulary.ts";

/** What two games can have in common and a page can name. */
export type TraitKind = "series" | "franchise" | "developer" | TermKind;

export interface Trait {
  /** A detail is a keyword that helps to rank but means too little to be named. */
  kind: TraitKind | "detail";
  id: number;
  /** How much it tells about a game, before its rarity. */
  weight: number;
  /** False for a detail, and for what is too general to be a reason. */
  named: boolean;
  /** What it already says. When two games share this trait, naming those too would say the same twice. */
  covers: Trait[];
}

export interface SimilarityGame {
  id: number;
  traits: Trait[];
  /**
   * Games that IGDB calls similar to this one. They get ahead a little and are
   * no reason: for a game it knows little about, IGDB lists the same few games.
   */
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

/** So many games are suggested on a page, by terms or by how they feel. */
export const SUGGESTED: SimilarityOptions = { count: 12, perSeries: 2 };

/** A trait that fewer games than this share of the catalog have is as telling as a trait gets. */
const RAREST = 1 / 10_000;
const RAREST_COUNT = 5;
/** Per trait only this many games are looked at, the best known first. */
const LONGEST_LIST = 1000;
/** Candidates that are compared in full. */
const SHORTLIST = 150;
const NEIGHBOUR_BONUS = 0.1;
const REVERSE_NEIGHBOUR_BONUS = 0.05;
const POPULARITY_BONUS = 0.3;
/** What a reason names besides the series or the developer. More doesn't fit below a cover. */
const NAMED_TRAITS = 2;
/**
 * What the reasons for a suggestion have to weigh together to be good ones,
 * as a share of the most that a trait can weigh. That both are visual novels
 * is enough. That both are shooters isn't, and shooters in space are.
 */
const GOOD_REASON = 0.4;
/** Suggestions without a good reason only fill the list up to this many. */
const ENOUGH_RESULTS = 6;
/** So many games are for a larger platform that sharing it says nothing. */
const LARGEST_PLATFORM = 5000;
/** Of these a reason names one, the first that two games share. */
const MAKERS: Trait["kind"][] = ["series", "franchise", "developer"];
const YEARS_PER_ERA = 5;
/** Per platform and era only the best known games are worth filling a list with. */
const LONGEST_ERA = 100;

/**
 * Finds similar games by their shared traits. Rare traits weigh more than
 * common ones: two games about falconry are closer than two adventures. The
 * weights are added up and not squared, so that several things in common beat
 * a single rare one. Games with a good reason come first. The others only fill
 * up a short list, and one that shares nothing worth naming isn't suggested.
 */
export class SimilarityIndex {
  readonly #games: SimilarityGame[];
  readonly #positions = new Map<number, number>();
  readonly #traitIds = new Map<string, number>();
  readonly #traits: Trait[] = [];
  /** Per trait the games that have it, best known first. */
  readonly #holders: number[][] = [];
  readonly #weights: Float64Array;
  /** Per game its traits, and the length of its trait vector: the root of all their weights together. */
  readonly #gameTraits: Int32Array[];
  readonly #lengths: Float64Array;
  readonly #neighbourOf = new Map<number, number[]>();
  readonly #eras = new Map<string, number[]>();
  readonly #platformGames = new Map<number, number>();
  readonly #popularity: Float64Array;
  readonly #scores: Float64Array;

  constructor(games: SimilarityGame[]) {
    this.#games = games.toSorted((a, b) => b.popularity - a.popularity || a.id - b.id);
    this.#games.forEach((game, position) => this.#positions.set(game.id, position));
    this.#gameTraits = this.#games.map((game, position) => this.#indexTraits(game, position));
    const rarest = Math.max(RAREST_COUNT, this.#games.length * RAREST);
    const mostTelling = Math.log(1 + this.#games.length / rarest);
    this.#weights = Float64Array.from(this.#traits, (trait, index) => {
      const holders = Math.max(this.#holders[index]!.length, rarest);
      return (trait.weight * Math.log(1 + this.#games.length / holders)) / mostTelling;
    });
    this.#lengths = Float64Array.from(this.#gameTraits, (traits) =>
      Math.sqrt(traits.reduce((sum, trait) => sum + this.#weights[trait]!, 0)),
    );
    const mostPopular = Math.log1p(this.#games[0]?.popularity ?? 0) || 1;
    this.#popularity = Float64Array.from(this.#games, (game) => Math.log1p(game.popularity) / mostPopular);
    this.#scores = new Float64Array(this.#games.length);
    this.#games.forEach((game, position) => {
      for (const neighbour of game.neighbours) push(this.#neighbourOf, neighbour, position);
      for (const platform of game.platforms) {
        this.#platformGames.set(platform, (this.#platformGames.get(platform) ?? 0) + 1);
        push(this.#eras, eraKey(platform, game.year), position, LONGEST_ERA);
        if (game.year !== null) push(this.#eras, eraKey(platform, null), position, LONGEST_ERA);
      }
    });
  }

  similarTo(gameId: number, options: Partial<SimilarityOptions> = {}): SimilarGame[] {
    const { count, perSeries } = { ...SUGGESTED, ...options };
    const position = this.#positions.get(gameId);
    if (position === undefined) return [];
    const game = this.#games[position]!;
    const picked = new Picker(game, perSeries);
    const weak: { other: SimilarityGame; reasons: Reason[] }[] = [];
    for (const candidate of this.#rank(position)) {
      if (picked.results.length >= count) break;
      const other = this.#games[candidate]!;
      if (!picked.accepts(other)) continue;
      const { reasons, isGood } = this.#explain(position, candidate);
      if (isGood) picked.add(other, reasons);
      else if (reasons.length > 0) weak.push({ other, reasons });
    }
    const enough = Math.min(ENOUGH_RESULTS, count);
    for (const { other, reasons } of weak) {
      if (picked.results.length >= enough) break;
      if (picked.accepts(other)) picked.add(other, reasons);
    }
    this.#fillFromEra(game, picked, enough);
    return picked.results;
  }

  #indexTraits(game: SimilarityGame, position: number): Int32Array {
    const indexes = new Set<number>();
    for (const trait of game.traits) {
      const key = keyOf(trait);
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
      const weight = this.#weights[trait]!;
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
        if (other.includes(trait)) shared += this.#weights[trait]!;
      }
    }
    return (
      (lengths > 0 ? shared / lengths : 0) +
      (this.#games[a]!.neighbours.includes(this.#games[b]!.id) ? NEIGHBOUR_BONUS : 0) +
      (this.#games[b]!.neighbours.includes(this.#games[a]!.id) ? REVERSE_NEIGHBOUR_BONUS : 0) +
      this.#popularity[b]! * POPULARITY_BONUS
    );
  }

  /** The series or developer first, because it explains the most, then what weighs most. */
  #explain(position: number, candidate: number): { reasons: Reason[]; isGood: boolean } {
    const other = this.#gameTraits[candidate]!;
    const shared = [...this.#gameTraits[position]!]
      .filter((trait) => other.includes(trait) && this.#traits[trait]!.named)
      .toSorted((a, b) => this.#weights[b]! - this.#weights[a]!);
    const covered = new Set(shared.flatMap((trait) => this.#traits[trait]!.covers.map(keyOf)));
    const telling = shared.filter((trait) => !covered.has(keyOf(this.#traits[trait]!)));
    const traits = telling.map((trait) => this.#traits[trait]!);
    // A franchise usually repeats the name of the series, and within one the studio is no news.
    const maker = MAKERS.flatMap((kind) => traits.find((trait) => trait.kind === kind) ?? []).slice(0, 1);
    const others = traits.filter((trait) => !MAKERS.includes(trait.kind)).slice(0, NAMED_TRAITS);
    const reasons: Reason[] = [...maker, ...others].flatMap(({ kind, id }) => (kind === "detail" ? [] : [{ kind, id }]));
    return { reasons, isGood: telling.reduce((sum, trait) => sum + this.#weights[trait]!, 0) >= GOOD_REASON };
  }

  #fillFromEra(game: SimilarityGame, picked: Picker, count: number): void {
    for (const platform of game.platforms) {
      if (this.#platformGames.get(platform)! > LARGEST_PLATFORM) continue;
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

const keyOf = (trait: Trait): string => `${trait.kind}:${trait.id}`;

function seriesOf(game: SimilarityGame): string[] {
  return game.traits.filter((trait) => trait.kind === "series" || trait.kind === "franchise").map(keyOf);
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
