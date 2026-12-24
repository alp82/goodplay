import { isAllOf, isShut, type Named, type Seen, see, seeAll, seenNow } from "./seen.ts";
import { isSpoiler } from "./spoilers.ts";
import type { Word } from "./words.ts";

/** Which covers of the planet would give a story away, and which of those somebody has seen. */
export class Secrets {
  /** The addresses of the words that give something away, by the number of their secret. 0 is harmless. */
  readonly #words: string[][] = [[]];
  readonly #byKey = new Map<string, number>();
  readonly #byWord = new Map<Word, number>();
  readonly #namesOf: (game: number) => Named[];

  constructor(namesOf: (game: number) => Named[]) {
    this.#namesOf = namesOf;
  }
  /** The same as `of`, for one word. It is asked for every cover in every picture. */
  ofWord(word: Word): number {
    let own = this.#byWord.get(word);
    if (own === undefined) this.#byWord.set(word, (own = this.of([word])));
    return own;
  }
  /** 0 for harmless words. The same words always give the same number. */
  of(words: readonly Word[]): number {
    const own = words.map(({ address }) => address).filter(isSpoiler).toSorted();
    if (own.length === 0) return 0;
    const key = own.join();
    let secret = this.#byKey.get(key);
    if (secret === undefined) this.#byKey.set(key, (secret = this.#words.push(own) - 1));
    return secret;
  }
  /** Under two secrets it stays hidden until both are known. */
  isShut(secret: number, game: number): boolean {
    return secret !== 0 && this.#isShut(seenNow(), secret, game);
  }
  #isShut(seen: Seen, secret: number, game: number): boolean {
    // Mostly somebody has seen all or nothing, and every cover asks in every picture.
    return seen.but.size === 0 ? !seen.isAll : isShut(seen, this.#words[secret]!, this.#namesOf(game));
  }
  /** Says of every game whether it stays hidden above these words. */
  shutter(words: readonly Word[]): (game: number) => boolean {
    const secret = this.of(words);
    return (game) => this.isShut(secret, game);
  }
  /** Whether nothing at all is hidden any more. */
  get isAllSeen(): boolean {
    return isAllOf(seenNow());
  }
  set(secret: number, game: number, isSeen: boolean): void {
    see(this.#words[secret]!, this.#namesOf(game), isSeen);
  }
  /** All covers of all words. Gives how it was before, for whoever shows that little by little. */
  setAll(isSeen: boolean): (secret: number, game: number) => boolean {
    const before = seenNow();
    seeAll(isSeen);
    return (secret, game) => !this.#isShut(before, secret, game);
  }
}
