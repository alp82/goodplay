import { isSpoiler } from "./spoilers.ts";
import type { Word } from "./words.ts";

/** What somebody has seen: all covers or none, and of each word those that are the other way round. */
interface Seen {
  isAll: boolean;
  but: Map<string, Set<number>>;
}
const KEPT = "goodplay-feel-seen";

function read(): Seen {
  try {
    const { isAll, but } = JSON.parse(sessionStorage.getItem(KEPT) ?? "") as { isAll: boolean; but: [string, number[]][] };
    return { isAll, but: new Map(but.map(([word, games]) => [word, new Set(games)])) };
  } catch {
    // Then all of them are hidden.
    return { isAll: false, but: new Map() };
  }
}

/** Which covers would give a story away, and which of those somebody has seen. That stays so for this visit. Games go by the number of their cover, which stays the same. */
export class Secrets {
  #seen = read();
  /** The words that give something away, by the number of their secret. 0 is harmless. */
  readonly #words: Word[][] = [[]];
  readonly #byKey = new Map<string, number>();
  readonly #byWord = new Map<Word, number>();
  readonly #idOf: (game: number) => number;

  constructor(idOf: (game: number) => number) {
    this.#idOf = idOf;
  }
  /** The same as `of`, for one word. It is asked for every cover in every picture. */
  ofWord(word: Word): number {
    let own = this.#byWord.get(word);
    if (own === undefined) this.#byWord.set(word, (own = this.of([word])));
    return own;
  }
  /** 0 for harmless words. The same words always give the same number. */
  of(words: readonly Word[]): number {
    const own = words.filter(({ address }) => isSpoiler(address)).toSorted((a, b) => a.at - b.at);
    if (own.length === 0) return 0;
    const key = own.map(({ at }) => at).join();
    let secret = this.#byKey.get(key);
    if (secret === undefined) this.#byKey.set(key, (secret = this.#words.push(own) - 1));
    return secret;
  }
  /** Under two secrets it stays hidden until both are known. */
  isShut(secret: number, game: number): boolean {
    return secret !== 0 && isShut(this.#seen, this.#words[secret]!, this.#idOf(game));
  }
  /** Says of every game whether it stays hidden above these words. */
  shutter(words: readonly Word[]): (game: number) => boolean {
    const secret = this.of(words);
    return (game) => this.isShut(secret, game);
  }
  /** Whether nothing at all is hidden any more. */
  get isAllSeen(): boolean {
    return this.#seen.isAll && this.#seen.but.size === 0;
  }
  set(secret: number, game: number, isSeen: boolean): void {
    const { isAll, but } = this.#seen;
    for (const { address } of this.#words[secret]!) {
      const own = but.get(address) ?? new Set();
      if (isAll === isSeen) own.delete(this.#idOf(game));
      else own.add(this.#idOf(game));
      if (own.size > 0) but.set(address, own);
      else but.delete(address);
    }
    this.#keep();
  }
  /** All covers of all words. Gives how it was before, for whoever shows that little by little. */
  setAll(isSeen: boolean): (secret: number, game: number) => boolean {
    const before = this.#seen;
    this.#seen = { isAll: isSeen, but: new Map() };
    this.#keep();
    return (secret, game) => !isShut(before, this.#words[secret]!, this.#idOf(game));
  }
  #keep(): void {
    const { isAll, but } = this.#seen;
    sessionStorage.setItem(KEPT, JSON.stringify({ isAll, but: [...but].map(([word, games]) => [word, [...games]]) }));
  }
}
const isShut = ({ isAll, but }: Seen, words: Word[], id: number): boolean => words.some(({ address }) => isAll === (but.get(address)?.has(id) ?? false));
