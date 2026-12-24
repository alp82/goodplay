import { isSpoiler } from "./spoilers.ts";
import type { Word } from "./words.ts";

/** What of a word is no secret any more: all of its covers but some, or only some. */
interface Opened {
  isWhole: boolean;
  but: Set<number>;
}
const KEPT = "goodplay-feel-seen";

function read(): Map<string, Opened> {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "[]") as [string, boolean, number[]][];
    return new Map(kept.map(([word, isWhole, but]) => [word, { isWhole, but: new Set(but) }]));
  } catch {
    // Then all of them are closed.
    return new Map();
  }
}

/** Which covers would give a story away, and which of those somebody has opened. That stays so for this visit. Games go by the number of their cover, which stays the same. */
export class Secrets {
  readonly #opened = read();
  /** The words that give something away, by the number of their group. Group 0 is harmless. */
  readonly #groups: Word[][] = [[]];
  readonly #byKey = new Map<string, number>();
  readonly #idOf: (game: number) => number;

  constructor(idOf: (game: number) => number) {
    this.#idOf = idOf;
  }
  /** 0 for harmless words. The same words always give the same number. */
  of(words: readonly Word[]): number {
    const own = words.filter(({ address }) => isSpoiler(address)).toSorted((a, b) => a.at - b.at);
    if (own.length === 0) return 0;
    const key = own.map(({ at }) => at).join();
    let group = this.#byKey.get(key);
    if (group === undefined) this.#byKey.set(key, (group = this.#groups.push(own) - 1));
    return group;
  }
  wordsOf(group: number): Word[] {
    return this.#groups[group]!;
  }
  /** Under two secrets it stays closed until both are known. */
  isShut(group: number, game: number): boolean {
    return this.#groups[group]!.some(({ address }) => {
      const opened = this.#opened.get(address);
      return !opened || opened.isWhole === opened.but.has(this.#idOf(game));
    });
  }
  /** Says of every game whether it stays closed above these words. */
  shutter(words: readonly Word[]): (game: number) => boolean {
    const group = this.of(words);
    return group === 0 ? () => false : (game) => this.isShut(group, game);
  }
  isAllOpen(group: number): boolean {
    return this.#groups[group]!.every(({ address }) => this.#opened.get(address)?.isWhole);
  }
  set(group: number, game: number, isOpen: boolean): void {
    for (const { address } of this.#groups[group]!) {
      let opened = this.#opened.get(address);
      if (!opened) this.#opened.set(address, (opened = { isWhole: false, but: new Set() }));
      if (opened.isWhole === isOpen) opened.but.delete(this.#idOf(game));
      else opened.but.add(this.#idOf(game));
    }
    this.#keep();
  }
  /** All covers of these words. Gives how it was before, for whoever shows that little by little. */
  setAll(group: number, isOpen: boolean): (game: number) => boolean {
    const before = this.#groups[group]!.map(({ address }) => this.#opened.get(address) ?? { isWhole: false, but: new Set<number>() });
    for (const { address } of this.#groups[group]!) this.#opened.set(address, { isWhole: isOpen, but: new Set() });
    this.#keep();
    return (game) => before.every(({ isWhole, but }) => isWhole !== but.has(this.#idOf(game)));
  }
  #keep(): void {
    sessionStorage.setItem(KEPT, JSON.stringify([...this.#opened].map(([word, { isWhole, but }]) => [word, isWhole, [...but]])));
  }
}
