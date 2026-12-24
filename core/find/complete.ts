// Runs in the browser, for each letter that somebody types.

/** What a search can be completed to (`completions.ts` makes it). */
export interface Completions {
  /** One in each line, the likeliest first. */
  known: string;
  /** Words that begin others and are finished all the same: "port" beside "portal". One in each line. */
  whole: string;
  /** Finished words that say nothing by themselves, such as "the". One in each line. */
  small: string;
}

/** So many words at the end of a text can be the beginning of one thing. */
const MOST_WORDS = 6;
/** One letter can become anything. */
const SHORTEST = 2;

/** How somebody types a name: without accents, apostrophes and colons, and in small letters. Spaces stay, because whoever types one has finished a word. */
export const plain = (text: string): string => text.normalize("NFKD").replace(/[\u0300-\u036f'’`´.,:!?]/g, "").toLowerCase().replace(/[-–—_/\s]+/g, " ");

export class Completer {
  readonly #known: { text: string; plain: string }[];
  readonly #exact: Set<string>;
  readonly #whole: Set<string>;
  readonly #small: Set<string>;

  constructor({ known, whole, small }: Completions) {
    // Whoever leaves out the first word means the same.
    this.#known = known.split("\n").flatMap((text) => (/^(?:the|an?) /.test(text) ? [text, text.replace(/^\w+ /, "")] : [text])).map((text) => ({ text, plain: plain(text) }));
    this.#exact = new Set(this.#known.map((one) => one.plain));
    this.#small = new Set(small.split("\n"));
    this.#whole = new Set([...whole.split("\n"), ...this.#small]);
  }

  /** What is missing behind a text, or nothing: "or" for "horr", and also for "games with horr". */
  restOf(text: string): string {
    const words = plain(text).trimStart().split(" ");
    const isOpen = words.at(-1) !== "";
    for (let count = Math.min(MOST_WORDS, words.length); count > 0; count -= 1) {
      const typed = words.slice(-count).join(" ");
      const said = typed.trim();
      if (said.length < SHORTEST) continue;
      if (this.#exact.has(said) || said.split(" ").every((word) => this.#small.has(word))) return "";
      // A finished word behind others is finished.
      if (count < words.length && (!isOpen || this.#whole.has(said))) continue;
      const found = this.#known.find((one) => one.plain.startsWith(typed));
      if (found) return behind(found.text, typed);
    }
    return "";
  }

  /** Whether the last word of a text is one, and not the beginning of another. */
  isFinished(text: string): boolean {
    const last = plain(text).split(" ").at(-1)!;
    return last === "" || /^\d+$/.test(last) || this.#whole.has(last) || this.#exact.has(last);
  }
}

/** The rest of a name as it is written, behind the part that somebody has typed in their own way. */
function behind(name: string, typed: string): string {
  let at = typed.length;
  while (at < name.length && plain(name.slice(0, at)).length < typed.length) at += 1;
  return name.slice(at);
}
