import { smooth } from "./play.ts";

/** How far a tower is open and how far it fills the sky, how wide its covers are, how far they reach to each side, and the gap beside them in words. */
export interface Room {
  opened: number;
  full: number;
  tile: number;
  half: number;
  gap: number;
}

/**
 * The open tower: the words beside the one in the middle make room for its games, until these fill the whole sky.
 * It counts in words from the middle, `o`. Whoever turns away from an open tower takes the room for it along, and it closes on the way.
 */
export class Opening {
  opened = 0;
  full = 0;
  tile = 0;
  half = 0;
  /** How much further apart two words are by that. */
  #wider = 0;
  /** The word that somebody turned away from, or came back from. It alone is still open. */
  #left: { k: number; far: number; isBack: boolean } | null = null;
  /** How far the open one is from the middle. */
  from = 0;

  /** `pitch` is how far one word is from the next without it. */
  set({ opened, full, tile, half, gap }: Room, pitch: number): void {
    [this.opened, this.full, this.tile, this.half] = [opened, full, tile, half];
    this.#wider = opened === 0 ? 0 : Math.max(0, 2 * half + pitch * gap - pitch) * opened;
  }
  get isWide(): boolean {
    return this.#wider > 0;
  }
  /** How large the word itself may be. */
  roomFor(pitch: number, s: number): number {
    return Math.max(this.#wider - 0.24 * pitch - 30 * s, this.tile * 2.4);
  }
  /** How much of the edge a hand has to go for the next word, more than its pitch. */
  get more(): number {
    return this.isLeft ? 0 : (this.#wider / 2) * (1 + this.full);
  }

  /** Somebody turns it away. */
  leaves(k: number): void {
    if (this.opened > 0 && this.#left?.isBack !== false) this.#left = { k, far: 0, isBack: false };
  }
  /** Whoever comes nearer again opens the one that is in the middle now. */
  returns(): void {
    if (this.#left) this.#left.isBack = true;
  }
  get isLeft(): boolean {
    return this.#left !== null && !this.#left.isBack;
  }
  /** Once in every picture, with the place of the wheel and how many words there are. */
  follow(at: number, n: number): void {
    const left = this.#left;
    if (left && this.opened === 0) this.#left = null;
    if (!left || this.opened === 0) return void (this.from = 0);
    if (left.isBack) {
      this.from *= 0.88;
      if (Math.abs(this.from) < 0.004) this.#left = null;
      return;
    }
    // Once it is out of sight it doesn't matter where it is, only on which side.
    if (left.far !== 0) return void (this.from = left.far);
    const away = left.k - at;
    this.from = away - Math.round(away / n) * n;
    if (Math.abs(this.from) > 12) this.from = left.far = 12 * Math.sign(this.from);
  }

  /** How far a word is pushed aside, in pixels. */
  aside(o: number): number {
    return this.#push(o - this.from);
  }
  /** The same, by how far it is from the open one. While the sky is full, one word's games lie beside the next one's. */
  #push(o: number): number {
    if (this.#wider === 0) return 0;
    const far = Math.abs(o);
    const single = (this.#wider / 2) * smooth(0, 1, far);
    return Math.sign(o) * (single + (this.#wider * Math.min(far, 1.6) - single) * this.full);
  }
  /** How far the tower of a word is open. */
  openAt(o: number): number {
    // The towers beside it are pushed out as they are, and open out there.
    return this.opened * Math.max(1 - smooth(0.08, 0.92, Math.abs(o - this.from)), smooth(0.6, 0.97, this.full));
  }
  /** How far those beside an open one lean away from it. */
  leanAt(o: number): number {
    if (this.opened === 0) return 0;
    const far = Math.abs(o - this.from);
    return this.opened * Math.sign(o - this.from) * smooth(0.2, 1, far) * 0.085 * Math.exp(-(far - 1) / 2.4);
  }
  /** The other way around: how many words lie in so many pixels. */
  inside(pixels: number, pitch: number): number {
    if (this.#wider === 0) return pixels / pitch;
    const along = pixels - this.from * pitch;
    let [low, high] = [0, Math.abs(along) / pitch];
    for (let k = 0; k < 14; k += 1) {
      const middle = (low + high) / 2;
      if (middle * pitch + this.#push(middle) < Math.abs(along)) low = middle;
      else high = middle;
    }
    return this.from + Math.sign(along) * low;
  }
  /** Where the wheel has to stand, so that a place is so many pixels aside while the open tower closes. */
  standsAt(place: number, pixels: number, { pitch, n }: { pitch: number; n: number }): number {
    let away = this.#left ? place - this.#left.k : 0;
    away -= Math.round(away / n) * n;
    return place - (pixels - this.#push(away)) / pitch;
  }
}
