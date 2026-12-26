import type { Ahead } from "./ahead.ts";
import { OPEN } from "./groups.ts";
import type { Look } from "./look.ts";
import type { Parts } from "./parts.ts";
import type { Turned } from "./travel.ts";
import type { Turning } from "./turning.ts";
import type { Word } from "./words.ts";

/** Other games stand on the words. Everything that knows a word by its place on the round hears where that is now. */
export class Change {
  readonly #parts: Parts;
  readonly #turning: Turning;
  readonly #ahead: Ahead;
  #lit: Word[] = [];
  /** How far the stars are turned beside the wheel, because they stay where they are when it changes. */
  #turned = 0;
  /** The word that somebody went to while the line had it away. When that goes first, or together with it, the planet still comes there. */
  wants: Word | null = null;
  constructor(parts: Parts, turning: Turning, ahead: Ahead) {
    [this.#parts, this.#turning, this.#ahead] = [parts, turning, ahead];
  }
  /** These words stand in the sentence, so they shine. */
  set lit(words: Word[]) {
    this.#lit = words;
    this.#lights();
  }
  #lights(): void {
    const { round } = this.#parts;
    round.lit = new Set(this.#lit.flatMap(({ at }) => (round.has(at) ? round.placeOf(at) : [])));
  }
  /** Goes to a word, or to the closest one that is there. */
  visits(word: Word): void {
    const { round, approach } = this.#parts;
    this.wants = round.has(word.at) ? null : word;
    approach.visit(round.placeOf(word.at), performance.now(), OPEN);
  }

  /** The words that have no game any more go, and others come. */
  comes(): void {
    const { play, round, spin, approach, walls, sky } = this.#parts;
    play.hints.ends();
    const stars = this.#starsAt();
    spin.changes(performance.now(), () => {
      const goes = round.changes();
      approach.changes(goes);
      this.#turning.changes(goes);
      walls.changes();
      sky.changes(goes);
      return goes;
    });
    this.#lights();
    this.#ahead.forgets();
    this.#turned += stars - this.#starsAt();
    const { wants } = this;
    if (wants && round.has(wants.at)) {
      this.wants = null;
      if (approach.zoom.to >= OPEN) this.visits(wants);
    }
    // It looks from the same height as before.
    round.settle(sky.look(round.at(Math.max(0, approach.zoom.at + approach.lean))));
  }

  /** How far the stars are turned. */
  get stars(): number {
    return this.#starsAt() + this.#turned;
  }
  #starsAt(): number {
    const { wheel, skipped, n } = this.#parts.round;
    return ((wheel.at - skipped) / n) * 6;
  }

  // --- What whoever leads everything to its new place has to know.
  /** The word that is open or opens now, if one does. */
  get open(): Word | null {
    const { round, approach: { zoom }, sky } = this.#parts;
    return zoom.to >= OPEN && !sky.opened.isIn ? round.words[round.goal]! : null;
  }
  get middle(): Word {
    const { round } = this.#parts;
    return round.words[round.center]!;
  }
  get look(): Look {
    return this.#parts.round.look;
  }
  /** How near one is, and how much of the whole planet makes room for the names beside a thumb. */
  get height(): { at: number; to: number; asides: number } {
    const { approach: { zoom }, side } = this.#parts;
    return { at: zoom.at, to: zoom.to, asides: side?.whole.asides ?? 0 };
  }
  /** How far each word is turned from the front, and from where on none is in sight. */
  readonly turns = (): Turned => {
    const { round, side } = this.#parts;
    const { pitch, tower, look: { r } } = round;
    return { of: new Map(round.words.map(({ at }, k) => [at, round.turnOf(k)])), end: Math.min(Math.PI, (round.reach(pitch + tower.half * tower.opened) * pitch) / r), hasColumns: !side && round.v < 0.5 };
  };
}
