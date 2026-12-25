import type { Point } from "../play.ts";
import type { Under } from "../round.ts";
import type { Side } from "../side.ts";
import type { Frame } from "./frame.ts";
import { type Place, polar } from "./place.ts";
import type { Written } from "./written.ts";

/** What a name is about: a word, a group or an area, by its number. */
export interface Lies {
  what: "word" | "group" | "area";
  id: number;
}

/** Which names and covers lie where in this picture, and what somebody means who presses there. */
export class Pressed {
  readonly #frame: Frame;
  #names: (Lies & Written)[] = [];
  #covers: { k: number; own: Place }[] = [];
  constructor(frame: Frame) {
    this.#frame = frame;
  }
  clear(): void {
    [this.#names, this.#covers] = [[], []];
  }
  name(lies: Lies, own: Written): void {
    this.#names.push({ ...lies, ...own });
  }
  cover(k: number, own: Place): void {
    this.#covers.push({ k, own });
  }
  nearest(at: Point, what: Lies["what"], within: number): number | null {
    let [best, least]: [number | null, number] = [null, within];
    for (const name of this.#names) {
      if (name.what !== what) continue;
      const { x, y } = turned(at, name);
      const away = Math.hypot(Math.max(0, Math.abs(x) - name.half), Math.max(0, Math.abs(y) - name.high));
      if (away < least) [best, least] = [name.id, away];
    }
    return best;
  }
  /** The word whose cover lies there. */
  #coverAt(at: Point): number | null {
    const own = this.#covers.findLast(({ own: cover }) => {
      const { x, y } = turned(at, cover);
      return Math.abs(x) < cover.size / 2 + 3 && Math.abs(y) < cover.size / 1.5 + 3;
    });
    return own?.k ?? null;
  }

  under(at: Point, side: Side): Under {
    const { s } = this.#frame;
    const step = Math.round(side.count);
    const land = (id: number | null): Under => (id === null ? null : { what: "land", land: id });
    const word = (k: number | null): Under => (k === null ? null : { what: "word", k });
    if (step === 0) {
      const area = this.nearest(at, "area", 12);
      if (area !== null) return { what: "area", area };
      return land(polar(side.whole.ball(), at).h < 6 ? side.whole.groupAt(at) : null);
    }
    if (step === 1) return land(at.x < this.#frame.wide - 54 * s && at.y > this.#frame.ceil ? side.fan.groupAt(at) : null);
    if (step === 4) return side.isGround(at) ? word(this.nearest(at, "word", 22)) : null;
    if (step === 3) return word(this.nearest(at, "word", 14));
    const cover = this.#coverAt(at);
    return word(cover) ?? land(this.nearest(at, "group", 14)) ?? word(this.nearest(at, "word", 24));
  }
}
/** A point as something that is turned sees it, from its middle. */
function turned(at: Point, { x, y, turn }: Point & { turn: number }): Point {
  const [dx, dy, c, s] = [at.x - x, at.y - y, Math.cos(turn), Math.sin(turn)];
  return { x: dx * c + dy * s, y: dy * c - dx * s };
}
