import { OTHER_MAP } from "../../core/planet/address.ts";
import { IN_TOWER, NONE, readWordFile, WORD_PLANET, type WordFile } from "../../core/word-planet/address.ts";
import { bring, Refused } from "../planet/bring.ts";
import type { Book } from "./book.ts";
import type { Change } from "./change.ts";
import type { Play } from "./play.ts";
import { askQuietly } from "./quietly.ts";
import { seenOn } from "./seen.ts";
import type { WallGame } from "./walls.server.ts";
import { ROUND_OF_WORDS, type Word } from "./words.ts";

/** The covers of so many words are on their way before the words are, as many as a large window shows on the wheels. */
const SOON = 24;
/** Milliseconds that a change waits for the wall that somebody stands before, so that it goes over into the new one at once. */
const WALL_WAITS = 700;

/** What the line leaves. */
interface Answer {
  file: WordFile;
  /** With somebody's own taste: the games that suit them. */
  own: number[] | null;
}
interface OpenWall {
  word: number;
  games: WallGame[];
}
interface Shown {
  play: Pick<Play, "glass" | "travel">;
  book: Book;
  change: Pick<Change, "open" | "middle" | "comes">;
}
interface Asked {
  map: string;
  /** The server has numbered its games anew since this page came. */
  onOther: () => void;
  element: HTMLElement;
}
const isNone = ({ counts }: Pick<WordFile, "counts">): boolean => counts.every((count) => count === 0);
const isForMe = (filter: string): boolean => new URLSearchParams(filter).has("me");
const isOther = (error: unknown): boolean => error instanceof Refused && error.status === OTHER_MAP;
/** Only for "Your taste", and most never need it. */
const bringsOwn = () => import("./own.ts");

/**
 * Which games stand on the planet of words: those that the line at the bottom leaves, and only the words that still have any.
 * What stands there always belongs to what somebody has chosen last. Until the answer to that is there, what stood there before stays for a moment. When it doesn't come, that goes, and the same is asked again.
 */
export class Left {
  readonly #asked: Asked;
  #shown: Shown | null = null;
  /** What the line says, as an address does. "" are all games. */
  #chosen = "";
  /** What stands there. */
  #now = "";
  #own: number[] | null = null;
  #stop = new AbortController();
  constructor(asked: Asked) {
    this.#asked = asked;
  }

  /** There is nothing to see, because nothing fits or because nobody knows yet what does. */
  #hides(isGone: boolean): void {
    const { element } = this.#asked;
    element.inert = isGone;
    element.toggleAttribute("data-none", isGone);
  }
  /** What the planet begins with, or null when it didn't come. */
  first(filter: string): Promise<Answer | null> {
    return filter ? this.#brings(filter).catch(() => null) : Promise.resolve(null);
  }
  /** Puts that there before anything is drawn. */
  begins(filter: string, answer: Answer | null, book: Book): Book {
    this.#chosen = filter;
    if (filter && (!answer || isNone(answer.file))) this.#hides(true);
    else if (answer) {
      [this.#now, this.#own] = [filter, answer.own];
      book.takes(book.only(answer.file));
    }
    return book;
  }
  /** From then on it can change. */
  shows(shown: Shown, answer: Answer | null): void {
    this.#shown = shown;
    seenOn(this.#asked.map);
    shown.play.glass.covers.onOther = this.#asked.onOther;
    // It didn't come together with everything else.
    if (this.#chosen && !answer) void this.#goes(this.#chosen);
  }

  async #brings(filter: string): Promise<Answer> {
    // Whose taste it is stands in no address, so that goes another way.
    const own = isForMe(filter) ? await (await bringsOwn()).bringOwn(filter, this.#asked.map) : null;
    return own ?? { file: readWordFile(await (await bring(`${WORD_PLANET}/only?${filter}&map=${this.#asked.map}`)).arrayBuffer()), own: null };
  }
  /** The games of some words, of those that stand there. */
  readonly wall = async (words: number[]): Promise<WallGame[]> => {
    try {
      return await this.#bringsWall(words, this.#now, this.#own);
    } catch (error) {
      if (isOther(error)) this.#asked.onOther();
      throw error;
    }
  };
  async #bringsWall(words: number[], filter: string, own: number[] | null): Promise<WallGame[]> {
    const names = words.map((word) => ROUND_OF_WORDS[word]!.address).toSorted();
    if (own) return (await bringsOwn()).bringOwnWall(names, own, this.#asked.map);
    const response = await bring(`${WORD_PLANET}/wall/${names.join(",")}?map=${this.#asked.map}${filter && `&${filter}`}`);
    return response.json() as Promise<WallGame[]>;
  }

  /** From now on the line says that. */
  readonly only = async (filter: string): Promise<void> => {
    // Somebody may have said something about a game meanwhile, and then the same words mean other games.
    if (filter === this.#chosen) {
      const isOld = isForMe(filter) && (await bringsOwn()).isOld();
      // And meanwhile they may have chosen something else.
      if (!isOld || filter !== this.#chosen) return;
    }
    this.#chosen = filter;
    await this.#goes(filter);
  };
  async #goes(filter: string): Promise<void> {
    const shown = this.#shown;
    if (!shown) return;
    const { play: { travel }, book, change } = shown;
    this.#stop.abort();
    // What was chosen before may have its answer and wait for its picture. It never comes under the name of this one.
    travel.begin(null);
    if (filter === this.#now && !isForMe(filter)) return this.#hides(false);
    this.#stop = new AbortController();
    const { signal } = this.#stop;
    const [wall, answer] = [isForMe(filter) ? null : this.#openWall(change.open, filter, null), await this.#asks(filter, signal)];
    if (answer === undefined || signal.aborted) return;
    const standing = book.only(answer?.file ?? null);
    // What stood there last waits below, and is there again as soon as something fits.
    if (isNone(standing)) return this.#hides(true);
    const own = answer?.own ?? null;
    const open = await this.#inTime(wall ?? this.#openWall(change.open, filter, own));
    if (!signal.aborted) this.#comes(shown, filter, { own, standing, open });
  }
  /** Asks until there is an answer. All games are here already, which is null. */
  async #asks(filter: string, signal: AbortSignal): Promise<Answer | null | undefined> {
    if (!filter) return null;
    const ask = async () => {
      try {
        return await this.#brings(filter);
      } catch (error) {
        if (isOther(error)) return this.#asked.onOther();
        // The games that stand there are none of those that the line speaks of.
        if (!signal.aborted) this.#hides(true);
        throw error;
      }
    };
    return (await askQuietly(ask, signal).catch(() => undefined)) ?? undefined;
  }
  /** The wall that somebody stands before, with the games that are left. */
  #openWall(word: Word | null, filter: string, own: number[] | null): Promise<OpenWall | null> | null {
    return word && this.#bringsWall([word.at], filter, own).then((games) => ({ word: word.at, games }), () => null);
  }
  #inTime<Wall>(wall: Promise<Wall | null> | null): Promise<Wall | null> | null {
    return wall && Promise.race([wall, new Promise<null>((done) => setTimeout(() => done(null), WALL_WAITS))]);
  }
  /** What one looks at stays, and everything moves together around it. */
  #comes({ play: { glass, travel }, book, change }: Shown, filter: string, { own, standing, open }: { own: number[] | null; standing: ReturnType<Book["only"]>; open: OpenWall | null }): void {
    for (const game of around(change.middle.at, standing)) glass.soon(game, 150);
    travel.begin(() => {
      [this.#now, this.#own] = [filter, own];
      book.takes(standing, open && standing.counts[open.word]! > 0 ? open : null);
      change.comes();
      this.#hides(false);
    });
  }
}

/** The best games of the words that will stand around that one, the closest first. */
function around(middle: number, { counts, best }: Pick<WordFile, "counts" | "best">): Set<number> {
  const all = counts.length;
  const far = (word: number) => Math.min(Math.abs(word - middle), all - Math.abs(word - middle));
  const words = [...counts.keys()].filter((word) => counts[word]! > 0).toSorted((a, b) => far(a) - far(b));
  return new Set(words.slice(0, SOON).flatMap((word) => [...best.subarray(word * IN_TOWER, (word + 1) * IN_TOWER)]).filter((game) => game !== NONE));
}
