import { IN_TOWER, NONE, SHOW, type WordFile } from "../../core/word-planet/address.ts";
import type { WallGame } from "./walls.server.ts";
import { ROUND_OF_WORDS, type Word } from "./words.ts";
import type { Games } from "./paint/covers.ts";
import type { Named } from "./seen.ts";

/** What stands below a cover. */
export type Told = Omit<WallGame, "place" | "color">;

/** Milliseconds until a wall that didn't come is asked for again, twice as long each time, and how often it gets longer. Whoever draws would ask for it in every picture. */
const [PAUSE, LONGER] = [1_000, 5];

/** How many games have each word, and the best of them, as in the file. */
type Standing = Pick<WordFile, "counts" | "best" | "tower">;

/** Which games stand on which word. The best of each are there from the beginning, and all others and every name come when somebody looks at a word. */
export class Book {
  readonly games: Games;
  onCome = (): void => {};
  /** A failed wall needs its next try, even without another gesture. */
  get isWaiting(): boolean {
    return this.#coming.size > 0 || this.#failed.size > 0;
  }
  #standing: Standing;
  /** What stands there without a filter. */
  readonly #all: Standing;
  readonly #told: (Told | undefined)[] = [];
  /** The number of each game here, by the one that it has on the map of all games. */
  readonly #at = new Map<number, number>();
  /** By their words, because some words have games in common that make a wall as well. */
  readonly #walls = new Map<string, number[]>();
  readonly #coming = new Map<string, Promise<number[] | null>>();
  /** Those that didn't come: how often, and from when on they are worth another try. */
  readonly #failed = new Map<string, { times: number; again: number }>();
  readonly #bring: (words: number[]) => Promise<WallGame[]>;

  constructor({ places, colors, counts, best, tower }: WordFile, bring: (words: number[]) => Promise<WallGame[]>) {
    this.#bring = bring;
    this.#standing = this.#all = { counts, best, tower };
    this.games = { places: [...places], colors: [...colors], images: [] };
    for (const [game, place] of places.entries()) this.#at.set(place, game);
  }

  /** What a filter leaves, in the numbers that games have here. Null is all of them again. */
  only(file: WordFile | null): Standing {
    if (!file) return this.#all;
    const own = [...file.places].map((place, k) => {
      const known = this.#at.get(place);
      if (known !== undefined) return known;
      const game = this.games.places.push(place) - 1;
      this.games.colors.push(...file.colors.subarray(k * 3, k * 3 + 3));
      this.#at.set(place, game);
      return game;
    });
    return { counts: file.counts, tower: file.tower, best: file.best.map((game) => (game === NONE ? NONE : own[game]!)) };
  }
  /** From now on these stand there. The walls are asked for again, but for one that has come along. */
  takes(standing: Standing, open: { word: number; games: WallGame[] } | null = null): void {
    this.onCome();
    this.#standing = standing;
    for (const kept of [this.#walls, this.#coming, this.#failed]) kept.clear();
    // How they run was for the computer until now. The next wall says it anew.
    for (const [game, told] of this.#told.entries()) if (told?.hint) this.#told[game] = { ...told, hint: null };
    if (open) this.#keep([open.word], open.games);
  }

  /** The words that have games, in the order in which they stand around the planet. */
  left(): Word[] {
    return ROUND_OF_WORDS.filter(({ at }) => this.#standing.counts[at]! > 0);
  }
  /** Whether a filter has taken games away. */
  get isLess(): boolean {
    return this.#standing !== this.#all;
  }
  /** How many games have a word. */
  count(word: number): number {
    return this.#standing.counts[word]!;
  }
  best(word: number, narrow = false): number[] {
    const ranked = [...this.#standing.best.subarray(word * IN_TOWER, (word + 1) * IN_TOWER)].filter((game) => game !== NONE);
    const { tower } = this.#standing;
    if (!narrow || !tower) return ranked;
    const front = [...tower.subarray(word * SHOW, (word + 1) * SHOW)].flatMap(position => ranked[position] ?? []);
    return [...front, ...ranked.filter(game => !front.includes(game))];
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

  /** Brings the name of a game, with all others of a word that has it. `isPressed`: somebody wants it now. */
  async name(game: number, isPressed = false): Promise<Told | undefined> {
    const words = [Math.floor(this.#standing.best.indexOf(game) / IN_TOWER)];
    if (!this.#told[game] && (isPressed || !this.#rests(words))) await this.come(words);
    return this.#told[game];
  }

  /** Whether they didn't come, and it is too early to ask again. */
  #rests(words: number[]): boolean {
    return performance.now() < (this.#failed.get(keyOf(words))?.again ?? 0);
  }
  /** Somebody turns to these, so they are asked for at once. */
  turnedTo(words: number[]): void {
    const failed = this.#failed.get(keyOf(words));
    if (failed) failed.again = 0;
  }
  /** The network is back. */
  tryAgain(): void {
    for (const failed of this.#failed.values()) failed.again = 0;
  }

  /** All games of a word, or those that some have in common, or undefined while they are on their way. Whoever asks for them brings them, unless they only want to know. */
  wall(words: number[], brings = true): number[] | undefined {
    const wall = this.#walls.get(keyOf(words));
    if (!wall && brings && !this.#rests(words)) void this.come(words);
    return wall;
  }
  /** The same for whoever waits, and at once. Null when they didn't come. */
  come(words: number[]): Promise<number[] | null> {
    const key = keyOf(words);
    const known = this.#walls.get(key);
    if (known) return Promise.resolve(known);
    let coming = this.#coming.get(key);
    if (!coming) {
      const asked = this.#standing;
      // Of what a filter has left since then, nobody needs an answer.
      const isStill = () => asked === this.#standing;
      coming = this.#bring(words).then((games) => (isStill() ? this.#keep(words, games) : null), () => (isStill() ? this.#lacks(key) : null)).finally(() => isStill() && this.#coming.delete(key));
      this.#coming.set(key, coming);
    }
    return coming;
  }

  #lacks(key: string): null {
    const times = this.#failed.get(key)?.times ?? 0;
    this.#failed.set(key, { times: times + 1, again: performance.now() + PAUSE * 2 ** Math.min(times, LONGER) });
    return null;
  }
  #keep(words: number[], games: WallGame[]): number[] {
    this.onCome();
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
    const wall = own.length === 0 && words.length === 1 ? this.best(words[0]!) : [...new Set(own)];
    this.#walls.set(keyOf(words), wall);
    this.#failed.delete(keyOf(words));
    return wall;
  }
}
const keyOf = (words: number[]): string => words.toSorted((a, b) => a - b).join();
