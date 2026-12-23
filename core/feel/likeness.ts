import { type Commonness, rowByRow, STRENGTH } from "./commonness.ts";
import { type Fingerprints, UNKNOWN } from "./fingerprints.ts";
import { weightOf } from "./weights.ts";

/** Pairs of games that are compared to learn how alike two of them usually are. */
const SAMPLE = 10_000;
/**
 * What a likeness means in points from 0 to 100, by how far it is above that
 * of two games picked at random, counted in standard deviations.
 */
const POINTS: [above: number, points: number][] = [[-2, 0], [0, 15], [1, 40], [2, 65], [3, 80], [4, 90]];
const MOST_POINTS = 100;
/** An aspect that hardly any game has counts as much as one of which the average game has this much. */
const RAREST = 0.02;

/** Games that are worked through before the next one of several has its turn. So much of the table fits into the memory that is fast. */
const GAMES_AT_ONCE = 1024;

/** Where the games of each column begin, the games, and what they have of it. */
interface Having {
  from: Uint32Array;
  rows: Uint32Array;
  arrows: Float32Array;
}

export interface Shared {
  column: number;
  /** How much it adds to the likeness, beyond what any game would. */
  weight: number;
}

/**
 * Tells how alike two games are. Every game is an arrow with a direction for
 * each aspect, and two games are as alike as their arrows point the same way.
 * An aspect that almost every game has counts less than a rare one. What nobody
 * could judge counts as in the average game, so it speaks neither for nor
 * against. The scores of the vector decide most, and choices such as the places
 * and the kind of game add a little.
 */
export class Likeness {
  readonly #prints: Fingerprints;
  readonly #common: Commonness;
  /** What an aspect counts at its strongest, by column. */
  readonly #weights: Float32Array;
  readonly #roots: Float32Array;
  /** Nearly every game has something of the scores, so each game has a number for each of them. */
  readonly #scores: number[];
  readonly #scoreArrows: Float32Array;
  /** A game has a few of the many choices, so only those are listed: where the list of each game begins, the columns and their part of the arrow. */
  readonly #choices: number[];
  readonly #from: Uint32Array;
  #choiceColumns = new Uint16Array(0);
  #choiceArrows = new Float32Array(0);
  /** The same choices the other way round: the games that have each of them. */
  #having: Having = { from: new Uint32Array(0), rows: new Uint32Array(0), arrows: new Float32Array(0) };
  #scale: [likeness: number, points: number][] = [];

  private constructor(prints: Fingerprints, common: Commonness) {
    const { aspects, size } = prints;
    this.#prints = prints;
    this.#common = common;
    this.#weights = Float32Array.from(aspects, (aspect, column) => {
      const usual = common.usual[column]!;
      return usual > 0 ? weightOf(prints.list, aspect) * Math.log(1 + 1 / Math.max(usual, RAREST)) : 0;
    });
    this.#roots = this.#weights.map(Math.sqrt);
    const counted = aspects.flatMap((_, column) => (this.#weights[column]! > 0 ? [column] : []));
    this.#scores = counted.filter((column) => aspects[column]!.kind === "score");
    this.#choices = counted.filter((column) => aspects[column]!.kind !== "score");
    this.#scoreArrows = new Float32Array(size * this.#scores.length);
    this.#from = new Uint32Array(size + 1);
  }

  static async of(prints: Fingerprints, common: Commonness): Promise<Likeness> {
    const likeness = new Likeness(prints, common);
    await likeness.#draw();
    likeness.#scale = likeness.#measure();
    return likeness;
  }

  /** From 0 to 1. */
  between(a: number, b: number): number {
    const width = this.#scores.length;
    let sum = 0;
    for (let index = 0, x = a * width, y = b * width; index < width; index += 1, x += 1, y += 1) sum += this.#scoreArrows[x]! * this.#scoreArrows[y]!;
    // Both lists are in the same order.
    let [x, y] = [this.#from[a]!, this.#from[b]!];
    const [endX, endY] = [this.#from[a + 1]!, this.#from[b + 1]!];
    while (x < endX && y < endY) {
      const [left, right] = [this.#choiceColumns[x]!, this.#choiceColumns[y]!];
      if (left === right) sum += this.#choiceArrows[x]! * this.#choiceArrows[y]!;
      if (left <= right) x += 1;
      if (right <= left) y += 1;
    }
    return sum;
  }

  /** One game with all games at once, by row. */
  withAll(row: number): Float32Array {
    return this.withEach([row])[0]!;
  }

  /**
   * Several games with all games at once. Most games have nothing of most
   * aspects, and what a game has nothing of adds nothing, so only its own are
   * looked at. All of them go through the same part of the table before the
   * next part, because reading it is what takes the longest.
   */
  withEach(rows: number[]): Float32Array[] {
    const { size } = this.#prints;
    const each = rows.map((row) => ({ own: this.#ownScores(row), all: new Float32Array(size) }));
    for (let from = 0; from < size; from += GAMES_AT_ONCE) {
      const to = Math.min(size, from + GAMES_AT_ONCE);
      for (const { own, all } of each) this.#addScores(own, all, from, to);
    }
    for (const [index, { all }] of each.entries()) this.#addChoices(rows[index]!, all);
    return each.map(({ all }) => all);
  }

  /** The scores that a game has something of, by their place in the table, and their part of its arrow. */
  #ownScores(row: number): { places: Uint32Array; parts: Float64Array } {
    const start = row * this.#scores.length;
    const arrow = this.#scoreArrows.subarray(start, start + this.#scores.length);
    const places = Uint32Array.from(arrow.keys()).filter((place) => arrow[place] !== 0);
    return { places, parts: Float64Array.from(places, (place) => arrow[place]!) };
  }

  /** Four games at a time, which takes half as long as one after the other. */
  #addScores({ places, parts }: { places: Uint32Array; parts: Float64Array }, all: Float32Array, start: number, end: number): void {
    const arrows = this.#scoreArrows;
    const width = this.#scores.length;
    const count = places.length;
    let other = start;
    for (; other + 3 < end; other += 4) {
      const first = other * width;
      const second = first + width;
      const third = second + width;
      const fourth = third + width;
      let a = 0;
      let b = 0;
      let c = 0;
      let d = 0;
      for (let index = 0; index < count; index += 1) {
        const place = places[index]!;
        const part = parts[index]!;
        a += part * arrows[first + place]!;
        b += part * arrows[second + place]!;
        c += part * arrows[third + place]!;
        d += part * arrows[fourth + place]!;
      }
      all[other] = a;
      all[other + 1] = b;
      all[other + 2] = c;
      all[other + 3] = d;
    }
    for (; other < end; other += 1) {
      let sum = 0;
      for (let index = 0; index < count; index += 1) sum += parts[index]! * arrows[other * width + places[index]!]!;
      all[other] = sum;
    }
  }

  #addChoices(row: number, all: Float32Array): void {
    const { from, rows, arrows } = this.#having;
    for (let own = this.#from[row]!; own < this.#from[row + 1]!; own += 1) {
      const [column, part] = [this.#choiceColumns[own]!, this.#choiceArrows[own]!];
      for (let at = from[column]!, end = from[column + 1]!; at < end; at += 1) all[rows[at]!]! += part * arrows[at]!;
    }
  }

  /** From 0 to 100, in a way that means the same however many games and traits there are. */
  points(likeness: number): number {
    let step = 1;
    while (step < this.#scale.length - 1 && likeness > this.#scale[step]![0]) step += 1;
    const [[from, low], [to, high]] = [this.#scale[step - 1]!, this.#scale[step]!];
    return to > from ? Math.min(high, Math.max(low, low + ((likeness - from) / (to - from)) * (high - low))) : high;
  }

  /** What makes these two more alike than the first one is to the average game, from most to least. */
  shared(a: number, b: number): Shared[] {
    const width = this.#prints.aspects.length;
    const { values } = this.#prints;
    return [...this.#scores, ...this.#choices]
      .flatMap((column) => {
        const [x, y] = [values[a * width + column]!, values[b * width + column]!];
        if (x === UNKNOWN || y === UNKNOWN) return [];
        const weight = this.#weights[column]! * STRENGTH[x]! * (STRENGTH[y]! - this.#common.usual[column]!);
        return weight > 0 ? [{ column, weight }] : [];
      })
      .toSorted((one, other) => other.weight - one.weight);
  }

  /** What an aspect counts at its strongest. The rarer, the more, and nothing when it says little about how alike two games are. */
  weight(column: number): number {
    return this.#weights[column]!;
  }

  /** How far a game stands out in an aspect, compared with the average game. */
  standsOut(row: number, column: number): number {
    const value = this.#prints.values[row * this.#prints.aspects.length + column]!;
    return value === UNKNOWN ? 0 : this.#weights[column]! * (STRENGTH[value]! - this.#common.usual[column]!);
  }

  /** Every arrow gets the length 1, so a game with a lot of everything isn't like all others. */
  async #draw(): Promise<void> {
    const { values, aspects, size } = this.#prints;
    const width = this.#scores.length;
    const part = (row: number, column: number) => {
      const value = values[row * aspects.length + column]!;
      return this.#roots[column]! * (value === UNKNOWN ? this.#common.usual[column]! : STRENGTH[value]!);
    };
    const columns: number[] = [];
    const parts: number[] = [];
    await rowByRow(size, (row) => {
      const [to, from] = [row * width, parts.length];
      let length = 0;
      for (let index = 0; index < width; index += 1) {
        const own = part(row, this.#scores[index]!);
        this.#scoreArrows[to + index] = own;
        length += own * own;
      }
      for (const column of this.#choices) {
        const own = part(row, column);
        if (own === 0) continue;
        columns.push(column);
        parts.push(own);
        length += own * own;
      }
      this.#from[row + 1] = parts.length;
      if (length === 0) return;
      const scale = 1 / Math.sqrt(length);
      for (let index = 0; index < width; index += 1) this.#scoreArrows[to + index]! *= scale;
      for (let index = from; index < parts.length; index += 1) parts[index]! *= scale;
    });
    this.#choiceColumns = Uint16Array.from(columns);
    this.#choiceArrows = Float32Array.from(parts);
    this.#having = this.#turnRound();
  }

  /** The games that have each choice, by the column of the choice. */
  #turnRound(): Having {
    const { size, aspects } = this.#prints;
    const from = new Uint32Array(aspects.length + 1);
    for (const column of this.#choiceColumns) from[column + 1]! += 1;
    for (let column = 0; column < aspects.length; column += 1) from[column + 1]! += from[column]!;
    const next = from.slice();
    const [rows, arrows] = [new Uint32Array(this.#choiceColumns.length), new Float32Array(this.#choiceColumns.length)];
    for (let row = 0; row < size; row += 1) {
      for (let at = this.#from[row]!; at < this.#from[row + 1]!; at += 1) {
        const to = next[this.#choiceColumns[at]!]!++;
        rows[to] = row;
        arrows[to] = this.#choiceArrows[at]!;
      }
    }
    return { from, rows, arrows };
  }

  #measure(): [number, number][] {
    const { size } = this.#prints;
    if (size < 2) return [[0, 0], [1, MOST_POINTS]];
    // Always the same pairs, so the same fingerprints give the same numbers.
    let next = 1;
    const pick = () => (next = (next * 48_271) % 2_147_483_647) % size;
    const sample = Float32Array.from({ length: SAMPLE }, () => {
      const [a, b] = [pick(), pick()];
      return this.between(a, a === b ? (b + 1) % size : b);
    });
    const mean = sample.reduce((sum, one) => sum + one, 0) / SAMPLE;
    const deviation = Math.sqrt(sample.reduce((sum, one) => sum + (one - mean) ** 2, 0) / SAMPLE);
    const steps = POINTS.map(([above, points]): [number, number] => [mean + above * deviation, points]);
    return [...steps.filter(([likeness]) => likeness < 1), [1, MOST_POINTS]];
  }
}
