import type { Light, Path } from "./light.ts";
import type { Color } from "./paint/looks.ts";
import { clamp, type Point, smooth } from "./play.ts";

/** Everything that a hand can do here and that nobody can see beforehand. */
export type Kind = "words" | "lands" | "areas" | "wall" | "nearer" | "further" | "keep" | "join" | "part" | "throw" | "marks";
/** One movement of a hand: which way the light takes, and how the thing moves with it. */
export interface Way {
  kind: Kind;
  paths: Path[];
  color: Color;
  /** It runs over covers, and has to be seen there. */
  isOnCovers?: boolean;
  /** What it is about goes away soon, so it doesn't wait for long. */
  isShort?: boolean;
  /** How far the light goes, in pixels. A short way takes less time. */
  long: number;
  /** From 0, which is its own place, to about 1, as far as a hand would take it. */
  move: (x: number) => void;
  /** A hand is there. True when it can take the thing over from where it is now, and otherwise that swings home. */
  take?: () => boolean;
}
interface Known {
  did: Kind[];
  shown: Partial<Record<Kind, number>>;
}
const KEPT = "goodplay.hands";
/** Whoever has seen one so often and never did it doesn't want it. */
const MOST = 3;
/** So long everything has to be still, in milliseconds: before the first one, and before each that follows. */
const WAITS = [1_500, 4_200, 7_500, 12_000];
const SHORT = 700;
/** How often it looks whether there is something to show, in milliseconds. */
const LOOKS = 200;
/** The light goes its way, the thing is held for a part of it, and is let go. In parts of the way. */
const [TAKES, LETS] = [0.2, 0.74];
/** Without movement the way itself glows for so long, in milliseconds. */
const GLOWS = 2600;

function known(): Known {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "") as Known;
    if (Array.isArray(kept.did) && kept.shown) return kept;
  } catch {
    // Then nothing was ever shown.
  }
  return { did: [], shown: {} };
}
/** As a hand moves: it starts and ends softly. */
const way = (t: number): number => {
  const u = clamp(t, 0, 1);
  return u * u * u * (10 - 15 * u + 6 * u * u);
};

/** Shows what a hand can do: light runs along the way that a hand would go and takes the thing with it, which then swings back. Whoever has done it never sees that again. */
export class Hints {
  readonly #calm: boolean;
  /** Whether a finger does it, and not a mouse. */
  readonly isTouch: boolean;
  #known = known();
  #now: Way | null = null;
  #since = 0;
  #quietAt = -1;
  #lookedAt = 0;
  /** So many were shown since a hand was there. */
  #many = 0;
  /** Where the thing is, and how fast. */
  #x = 0;
  #v = 0;
  /** When a hand came, or 0, and whether it has the thing now: then nothing here moves it any more. */
  #gone = 0;
  #isTaken = false;
  readonly #a: Point = { x: 0, y: 0 };
  readonly #b: Point = { x: 0, y: 0 };

  /** How much of the sign for coming nearer is there (nearer.ts), from 0 to 1. */
  sign = 0;

  constructor(calm: boolean, isTouch: boolean) {
    [this.#calm, this.isTouch] = [calm, isTouch];
  }
  get speaks(): Kind | null {
    return this.#now?.kind ?? null;
  }
  #keep(): void {
    try {
      localStorage.setItem(KEPT, JSON.stringify(this.#known));
    } catch {
      // Without room it is forgotten with the page.
    }
  }
  /** Whether somebody has done it already. */
  knows(kind: Kind): boolean {
    return this.#known.did.includes(kind);
  }
  /** Somebody has done it. */
  did(kind: Kind): void {
    if (this.knows(kind)) return;
    this.#known.did.push(kind);
    this.#keep();
  }
  #times(kind: Kind): number {
    return this.knows(kind) ? MOST : (this.#known.shown[kind] ?? 0);
  }

  /** A hand is there. The light goes out, and the thing goes on from where it is. */
  touch(now: number): void {
    this.#quietAt = -1;
    this.#many = clamp(this.#many, 1, 2);
    if (!this.#now || this.#gone) return;
    this.#gone = now;
    if (this.#now.take?.()) [this.#x, this.#v, this.#isTaken] = [0, 0, true];
  }
  /** At once, because what it moves gets another place. A hint knows only the one where it began. */
  ends(): void {
    if (!this.#isTaken) this.#now?.move(0);
    this.#drop();
  }
  #drop(): void {
    [this.#now, this.#x, this.#v, this.#gone, this.#isTaken] = [null, 0, 0, 0, false];
  }

  /** Once in every picture, before anything is laid out. `ways` is only asked while everything is still. */
  tick(now: number, since: number, isStill: boolean, ways: () => Way[]): void {
    if (this.#now) return this.#goes(this.#now, now, Math.min(since, 34) / 1000);
    if (!isStill) return void (this.#quietAt = -1);
    if (this.#quietAt < 0) this.#quietAt = now;
    const quiet = now - this.#quietAt;
    if (quiet < SHORT || now - this.#lookedAt < LOOKS) return;
    this.#lookedAt = now;
    const isDue = quiet >= WAITS[Math.min(this.#many, WAITS.length - 1)]!;
    // The one that was shown least, in the order in which they come.
    const [next] = ways().filter(({ kind, isShort }) => (isDue || isShort) && this.#times(kind) < MOST).toSorted((a, b) => this.#times(a.kind) - this.#times(b.kind));
    if (isDue) this.#quietAt = now;
    if (!next) return;
    this.#many += 1;
    this.#drop();
    [this.#now, this.#since] = [next, now];
    this.#known.shown[next.kind] = this.#times(next.kind) + 1;
    this.#keep();
  }

  /** How long the light is on its way. */
  #takes({ long }: Way): number {
    return 760 + 0.62 * Math.min(900, long);
  }
  #goes(own: Way, now: number, s: number): void {
    const t = now - this.#since;
    const goneFor = this.#gone ? now - this.#gone : 0;
    if (this.#calm || this.#isTaken) {
      if (goneFor > 130 || (this.#calm && t > GLOWS)) this.#drop();
      return;
    }
    const at = way((t - 220) / this.#takes(own));
    const isHeld = !this.#gone && at > TAKES && at < LETS;
    const aim = isHeld ? (at - TAKES) / (LETS - TAKES) : 0;
    // Held it follows closely, as something heavy under a finger. Let go it swings home, and with a hand at work it does so without swinging.
    const [stiff, slow] = isHeld ? [420, 34] : this.#gone ? [260, 31] : [92, 8.2];
    this.#v += ((aim - this.#x) * stiff - this.#v * slow) * s;
    this.#x += this.#v * s;
    const isOver = this.#gone ? goneFor > 130 : t - 220 > this.#takes(own) * 1.3;
    if (!isOver || Math.abs(this.#x) > 0.004 || Math.abs(this.#v) > 0.05) return own.move(this.#x);
    own.move(0);
    this.#drop();
  }

  /** After everything else. */
  draw(light: Light, now: number): void {
    const own = this.#now;
    if (!own || own.paths.length === 0) return;
    const left = this.#gone ? 1 - smooth(0, 130, now - this.#gone) : 1;
    if (left < 0.01) return;
    if (this.#calm) this.#glow(light, own, Math.sin(Math.PI * clamp((now - this.#since) / GLOWS, 0, 1)) ** 2 * left);
    else this.#comet(light, own, now - this.#since, left);
    light.put();
  }
  #glow(light: Light, { paths, color }: Way, alpha: number): void {
    for (const path of paths) light.line(path, 0, 1, { color, alpha: 0.55 * alpha, wide: 40, core: 1.4, tail: 0 });
  }
  /** A line of light with a hot head. It gathers where a hand would take hold, and its tail runs after it. */
  #comet(light: Light, own: Way, t: number, left: number): void {
    const takes = this.#takes(own);
    const [head, end] = [way((t - 220) / takes), way((t - 550) / takes)];
    const alpha = left * smooth(0, 240, t) * (1 - smooth(takes * 0.86 + 220, takes * 1.12 + 220, t));
    const isMany = own.paths.length > 2;
    const { color } = own;
    const shade = own.isOnCovers ? 0.75 : 0;
    const line = isMany ? { alpha: alpha * 0.8, wide: 40, core: 2.2 } : { alpha, wide: this.isTouch ? 56 : 64, core: 3.4 };
    // It presses down where it takes hold, and opens again when it lets go.
    const press = smooth(0, 220, t) * (1 - 0.32 * smooth(TAKES - 0.12, TAKES, head) + 0.5 * smooth(LETS, 1, head));
    const r = (isMany ? 14 : this.isTouch ? 36 : 42) * press;
    const [a, b] = [this.#a, this.#b];
    for (const path of own.paths) {
      light.line(path, end, head, { color, shade, ...line });
      path(head, a);
      path(Math.min(1, head + 0.01), b);
      light.spark({ x: a.x, y: a.y, r, turn: Math.atan2(b.y - a.y, b.x - a.x), long: 1 + 2.6 * (head - end) }, color, 0.95 * alpha, shade * 0.7);
    }
  }
}
