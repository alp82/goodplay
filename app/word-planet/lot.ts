import type { Round } from "./round.ts";
import { isSpoiler } from "./spoilers.ts";
import type { Place } from "./groups.ts";

/** Where the browser remembers which words the die has brought already, until the window is closed. */
const KEY = "goodplay:thrown";
/** Groups that nobody wants to be handed. */
const NEVER = new Set(["Time and money", "Be warned"]);
/** A word with fewer games is found, and not thrown. Of what a filter leaves every one will do. */
const LEAST = 30;

interface Bag {
  areas: Place[];
  words: string[];
}

/** Which word the die brings: every area comes once before one comes again, and every word once. */
export class Lot {
  readonly #round: Round;
  readonly #bag: Bag;
  constructor(round: Round) {
    this.#round = round;
    this.#bag = readBag();
  }

  isGood(k: number): boolean {
    const { words, blocks, landAt, lit, play, center } = this.#round;
    const { worth, address, at } = words[k]!;
    return worth > 0 && play.book.count(at) >= (play.book.isLess ? 1 : LEAST) && !NEVER.has(blocks[landAt[k]!]!.land.name) && !isSpoiler(address) && !lit.has(k) && k !== center;
  }

  /** The next area of the bag that has a word to give. A filter may have taken all words of the others, and they wait. */
  #area(able: Set<Place>): Place | null {
    const { areas } = this.#bag;
    const here = this.#round.words[this.#round.center]!.area;
    if (!areas.some((area) => able.has(area))) {
      const more = [...able].filter((area) => !areas.includes(area));
      for (let k = more.length - 1; k > 0; k -= 1) {
        const other = Math.floor(Math.random() * (k + 1));
        [more[k], more[other]] = [more[other]!, more[k]!];
      }
      if (more.at(-1) === here) more.reverse();
      areas.push(...more);
    }
    const at = areas.findLastIndex((area) => able.has(area));
    return at < 0 ? null : areas.splice(at, 1)[0]!;
  }

  draw(): number {
    const { words, landAt } = this.#round;
    const good = [...words.keys()].filter((k) => this.isGood(k));
    const area = this.#area(new Set(good.map((k) => words[k]!.area)));
    const had = new Set(this.#bag.words);
    const all = good.filter((k) => words[k]!.area === area);
    const fresh = all.filter((k) => !had.has(words[k]!.address));
    const able = fresh.length > 0 ? fresh : all;
    // First a group, so that a long one doesn't win all the time, and then one of its words.
    const lands = [...new Set(able.map((k) => landAt[k]!))];
    const land = lands[Math.floor(Math.random() * lands.length)];
    const list = able.filter((k) => landAt[k] === land);
    let left = Math.random() * list.reduce((sum, k) => sum + words[k]!.worth ** 2, 0);
    const k = list.find((one) => (left -= words[one]!.worth ** 2) <= 0) ?? list[0] ?? this.#round.center;
    this.#bag.words.push(words[k]!.address);
    keepBag(this.#bag);
    return k;
  }
}

function readBag(): Bag {
  try {
    const { areas, words } = JSON.parse(sessionStorage.getItem(KEY) ?? "") as Bag;
    return { areas, words };
  } catch {
    return { areas: [], words: [] };
  }
}
function keepBag(bag: Bag): void {
  // A browser may forbid it. Then a word may come twice.
  try {
    sessionStorage.setItem(KEY, JSON.stringify(bag));
  } catch {}
}
