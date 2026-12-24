import type { Point } from "./play.ts";
import type { Place } from "./groups.ts";

/** Something that has just happened on the planet, and where. */
export type Moment =
  /** The die was thrown, and lies there and shows an area, with the word that it brought when it turned the wheels of words. */
  | { what: "thrown" | "landed"; at: Point; area: Place; word?: number }
  /** A word has passed the top of a wheel, or a wheel has come to rest. */
  | { what: "notch" | "rested"; at: Point; ring: 0 | 1 | 2 }
  /** Somebody goes nearer or further. */
  | { what: "level"; from: number; to: number }
  /** The birds leave a cover, or all of them, from where somebody pressed. */
  | { what: "lifted"; at: Point }
  /** A word's echo stays as a moon, or two moons become one. */
  | { what: "caught" | "joined"; at: Point; areas: Place[] };

/** The one place where effects hear what happens. The planet tells it and knows nobody who listens. */
export class Moments {
  readonly #heard = new Set<(moment: Moment) => void>();
  hear(then: (moment: Moment) => void): () => void {
    this.#heard.add(then);
    return () => this.#heard.delete(then);
  }
  tell(moment: Moment): void {
    for (const then of this.#heard) then(moment);
  }
}
