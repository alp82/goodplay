import type { Glass } from "./paint/glass.ts";
import type { Hit, Point } from "./play.ts";
import type { Place } from "./groups.ts";
import type { Word } from "./words.ts";

/** Something that has just happened on the planet, and where. */
export type Moment =
  /** The die was thrown: where it lies, and the area that it will show. */
  | { what: "thrown"; at: Point; area: Place }
  /** It lies there and shows that area, with the place of the word that it brought when it turned the wheels of words. */
  | { what: "landed"; at: Point; area: Place; word?: number }
  /** A word has passed the top of its wheel: where that top is. */
  | { what: "notch"; at: Point; ring: 0 | 1 | 2 }
  /** One of the wheels that the die turned has come to rest: 1 is that of the groups, 2 that of the areas. */
  | { what: "rested"; at: Point; ring: 0 | 1 | 2 }
  /** Somebody sets out from one level to another one, by their heights (`groups.ts`). `Sight.z` says how far they are. */
  | { what: "level"; from: number; to: number }
  /** The birds leave a cover, or all of them: where somebody pressed. */
  | { what: "lifted"; at: Point }
  /** The echo of a word begins to wait in the sky: where, and its area. */
  | { what: "offered"; at: Point; areas: Place[] }
  /** It was caught and stays as a moon: where, and its area. */
  | { what: "caught"; at: Point; areas: Place[] }
  /** Two moons touch and are one: where they touch, and the areas of all that are one now. */
  | { what: "joined"; at: Point; areas: Place[] }
  /** One came off: where the last thread tore. */
  | { what: "parted"; at: Point }
  /** A moon goes home into the ground: where it was, and its area. */
  | { what: "home"; at: Point; areas: Place[] };

/** A name as it stands in this picture: its middle, half of how wide it is, how large its letters are, how it is turned, and how much of it is there, from 0 to 1. */
export interface Label extends Point {
  what: "word" | "group" | "area";
  text: string;
  area: Place;
  half: number;
  size: number;
  /** Half of how high its letters are together, where they may stand in two lines. */
  high?: number;
  turn: number;
  seen: number;
}
/** A moon as it is seen in this picture, and whether it is one with another one. */
export interface MoonSeen extends Point {
  r: number;
  word: Word;
  isOne: boolean;
  bend: Bend;
}
/** How much longer something round is across, and along the rising diagonal, as parts of its size. */
export type Bend = readonly [across: number, along: number];
/** The world that several moons share, and which moons those are. */
export interface Shared extends Point {
  r: number;
  bend: Bend;
  moons: readonly MoonSeen[];
}
/** What one sees in this picture. All places are pixels of the window, and it is only good for as long as the picture is drawn. */
export interface Sight {
  now: number;
  /** Milliseconds since the last picture. */
  since: number;
  /** The painter. What is put there now lies on top of everything else. */
  glass: Glass;
  /** The window, and how much of its height is free above the glass line. */
  wide: number;
  tall: number;
  /** How large everything is, against the window that it was drawn for. */
  scale: number;
  isPhone: boolean;
  /** Whoever asked for less movement gets none. */
  calm: boolean;
  /** Somebody's hand is on the planet. */
  isHeld: boolean;
  /** How near one is, and which level one goes to. Both are the same at rest. */
  z: number;
  to: number;
  /** How far one is inside of a moon, from 0 to 1. */
  inMoon: number;
  /** The planet's circle. On a phone its right side stands in the middle of the window from the columns on. */
  ground: Point & { r: number };
  /** How much of it is there. It comes last on the way from a game's page. */
  there: number;
  /** How far the middle of its edge is turned from the top: a quarter to the right on a phone. */
  front: number;
  /** Which place between words is at the middle of the edge, and how many words a second pass there. With more than 0 they go to the left, and up on a phone. `moved` is how many pixels everything on the edge went since the last picture, whichever way. Before a wall the die may leave out many words, and `at` never jumps because of that. */
  at: number;
  speed: number;
  moved: number;
  /** Where the wheel will come to rest, and how many pixels one word is from the next. */
  rests: number;
  pitch: number;
  /** The word in the middle, with its area, and its group. */
  word: Word;
  group: string;
  /** Names of areas, groups and words. */
  labels: readonly Label[];
  /** Covers that can be seen, the ones on top last. */
  covers: readonly Hit[];
  /** The one that came closer because somebody means it, as large as it is now. */
  meant: Hit | null;
  /** From far away: the area that a mouse points at, or that the keys would press. */
  area: Place | null;
  die: Point;
  moons: readonly MoonSeen[];
  shared: readonly Shared[];
  isGround(at: Point): boolean;
  /** How high the edge of the planet is there, seen from above. */
  edge(x: number): number;
  /** The free sky there: from below the page's head down to the first cover, or to the edge. Moons may stand in it, and on a phone there is only sky below the words when there are moons. */
  sky(x: number): { from: number; to: number };
}

/** The one place where effects hear what happens and see what is there. The planet tells it and knows nobody who listens. */
export class Moments {
  readonly #heard = new Set<(moment: Moment) => void>();
  readonly #watched = new Set<(sight: Sight) => void>();
  /** `then` hears each moment as it happens. Gives what ends that. */
  hear(then: (moment: Moment) => void): () => void {
    this.#heard.add(then);
    return () => this.#heard.delete(then);
  }
  tell(moment: Moment): void {
    for (const then of this.#heard) then(moment);
  }
  /** `then` sees every picture once all else is drawn. Gives what ends that. */
  watch(then: (sight: Sight) => void): () => void {
    this.#watched.add(then);
    return () => this.#watched.delete(then);
  }
  get isWatched(): boolean {
    return this.#watched.size > 0;
  }
  show(sight: Sight): void {
    for (const then of this.#watched) then(sight);
  }
}
