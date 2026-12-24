import { IN_TOWER, NONE, type WordFile } from "../../core/word-planet/address.ts";
import type { WallGame } from "../routes/planet-words.ts";
import type { Games } from "./paint/covers.ts";
import type { Named } from "./seen.ts";

/** What stands below a cover. */
export type Told = Omit<WallGame, "place" | "color">;

/** Which games stand on which word. The best of each are there from the beginning, and all others and every name come when somebody looks at a word. */
export class Book {
  readonly games: Games;
  readonly #counts: Uint16Array;
  readonly #best: Uint16Array;
  readonly #told: (Told | undefined)[] = [];
  /** The number of each game here, by the one that it has on the map of all games. */
  readonly #at = new Map<number, number>();
  /** By their words, because some words have games in common that make a wall as well. */
  readonly #walls = new Map<string, number[]>();
  readonly #coming = new Map<string, Promise<number[] | null>>();
  readonly #bring: (words: number[]) => Promise<WallGame[]>;

  constructor({ places, colors, counts, best }: WordFile, bring: (words: number[]) => Promise<WallGame[]>) {
    [this.#counts, this.#best, this.#bring] = [counts, best, bring];
    this.games = { places: [...places], colors: [...colors], images: [] };
    for (const [game, place] of places.entries()) this.#at.set(place, game);
  }

  /** How many games have a word. */
  count(word: number): number {
    return this.#counts[word]!;
  }
  best(word: number): number[] {
    return [...this.#best.subarray(word * IN_TOWER, (word + 1) * IN_TOWER)].filter((game) => game !== NONE);
  }
  /** What a game is known by the next time as well: its place on the map, and its number in the catalog as soon as that is here. */
  namesOf(game: number): Named[] {
    const [place, told] = [this.games.places[game], this.#told[game]];
    const names: Named[] = place == null ? [] : [place];
    if (told) names.push(`game ${told.id}`);
    return names;
  }
  /** Name and score of a game, as soon as the wall of one of its words is here. */
  told(game: number): Told | undefined {
    return this.#told[game];
  }

  /** Brings the name of a game, with all others of a word that has it. */
  async name(game: number): Promise<Told | undefined> {
    if (!this.#told[game]) await this.come([Math.floor(this.#best.indexOf(game) / IN_TOWER)]);
    return this.#told[game];
  }

  /** All games of a word, or those that some have in common, or undefined while they are on their way. Whoever asks for them brings them. */
  wall(words: number[]): number[] | undefined {
    const wall = this.#walls.get(keyOf(words));
    if (!wall) void this.come(words);
    return wall;
  }
  /** The same for whoever waits. Null when they didn't come, and then the next one asks again. */
  come(words: number[]): Promise<number[] | null> {
    const key = keyOf(words);
    const known = this.#walls.get(key);
    if (known) return Promise.resolve(known);
    let coming = this.#coming.get(key);
    if (!coming) {
      coming = this.#bring(words).then((games) => this.#keep(words, games), () => null).finally(() => this.#coming.delete(key));
      this.#coming.set(key, coming);
    }
    return coming;
  }

  #keep(words: number[], games: WallGame[]): number[] {
    const own = games.map(({ place, color, ...told }) => {
      const { places, colors, images } = this.games;
      // One that has no place on the map is told apart by its own number, below all places.
      const key = place ?? -1 - told.id;
      let game = this.#at.get(key);
      if (game === undefined) {
        game = places.push(place) - 1;
        colors.push(color >> 16, (color >> 8) & 255, color & 255);
        this.#at.set(key, game);
      }
      if (told.coverImageId) images[game] = told.coverImageId;
      this.#told[game] = told;
      return game;
    });
    // What stands in the open tower stays in its place.
    const best = words.length === 1 ? this.best(words[0]!) : [];
    const wall = [...best, ...new Set(own).difference(new Set(best))];
    this.#walls.set(keyOf(words), wall);
    return wall;
  }
}
const keyOf = (words: number[]): string => words.toSorted((a, b) => a - b).join();
