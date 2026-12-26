import { OTHER_MAP } from "../../core/planet/address.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { bring, Refused } from "./bring.ts";
import type { Ground } from "./ground.ts";

/** The names and scores of the games that somebody comes near to, a part of the planet at a time. */
export class Cards {
  readonly #ground: Ground;
  readonly #sheetOf: Uint16Array;
  readonly #cards = new Map<number, GameCard>();
  readonly #asked = new Map<number, Promise<void>>();
  onCome: () => void = () => {};

  readonly #onOther: () => void;

  constructor(ground: Ground, onOther: () => void) {
    this.#onOther = onOther;
    this.#ground = ground;
    this.#sheetOf = new Uint16Array(ground.games.ids.length);
    const { sheets, who } = ground.tiers[0]!;
    for (const [number, { from, count }] of sheets.entries()) for (let at = from; at < from + count; at += 1) this.#sheetOf[who[at * 2]!] = number;
  }

  /** What is known already. If that is nothing, somebody asks for it. */
  get(index: number): GameCard | null {
    const card = this.#cards.get(index);
    if (!card) void this.#ask(this.#sheetOf[index]!);
    return card ?? null;
  }

  /** Only what is known already. */
  known(index: number): GameCard | undefined {
    return this.#cards.get(index);
  }

  async bring(index: number): Promise<GameCard | null> {
    if (!this.#cards.has(index)) await this.#ask(this.#sheetOf[index]!);
    return this.#cards.get(index) ?? null;
  }

  #ask(sheet: number): Promise<void> {
    let asked = this.#asked.get(sheet);
    if (!asked) {
      asked = this.#read(sheet).catch((error: unknown) => {
        if (error instanceof Refused && error.status === OTHER_MAP) this.#onOther();
        // The next one who wants to know asks again, but not at once.
        setTimeout(() => this.#asked.delete(sheet), 5_000);
      });
      this.#asked.set(sheet, asked);
    }
    return asked;
  }

  async #read(sheet: number, fresh = false): Promise<void> {
    const map = this.#ground.file.split("/").at(-1)!;
    const response = await bring(`/planet/games/${sheet}?map=${map}`, fresh ? { cache: "reload" } : {});
    const cards = (await response.json()) as GameCard[];
    const { from, count } = this.#ground.tiers[0]!.sheets[sheet]!;
    const { who } = this.#ground.tiers[0]!;
    const { ids } = this.#ground.games;
    const numbers = new Map<number, number>();
    for (let at = from; at < from + count; at += 1) numbers.set(ids[who[at * 2]!]!, who[at * 2]!);
    for (const card of cards) {
      const index = numbers.get(card.id);
      if (index !== undefined) this.#cards.set(index, card);
    }
    this.onCome();
    if ([...numbers.values()].some((index) => !this.#cards.has(index))) {
      if (!fresh) return this.#read(sheet, true);
      throw new Error("Incomplete sheet");
    }
  }
}
