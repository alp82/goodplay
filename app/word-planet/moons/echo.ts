import { colorOf } from "../draw-words.ts";
import { broken } from "../lines.ts";
import { Rings } from "../paint/ring.ts";
import { clamp, type Play, type Point, smooth } from "../play.ts";
import type { Round } from "../round.ts";
import { drawBall } from "./ball.ts";
import type { Orb } from "./moon.ts";
import type { Moons } from "./moons.ts";
import { fitted } from "./names.ts";
import { COVER } from "./shape.ts";

/** How long it waits, in milliseconds, once it is there. */
const LASTS = 5_200;
/** Its name stands below the page's head, in pixels. */
const HEAD = 84;
/** Beyond this height somebody has looked at a wall, and below the other one they have left it. */
const [INSIDE, LEFT] = [7.75, 7.6];

/** What stays of a word that somebody leaves. */
interface Trace extends Orb {
  k: number;
  /** From 0 to 1, how far it has come from its word to where it waits. */
  e: number;
  /** How much of its time is left. */
  left: number;
  seen: number;
  isOver: boolean;
}

/** Whoever leaves the wall of a word sees it wait in the sky for a moment, inside a ring that runs out. Caught, it stays as a moon. */
export class Echo {
  readonly #play: Play;
  readonly #round: Round;
  readonly #moons: Moons;
  readonly #rings: Rings;
  #now: Trace | null = null;
  /** The one before goes while the new one comes. */
  #before: Trace | null = null;
  /** The word whose games filled the sky, or -1. */
  #looked = -1;
  /** A hand is on it. */
  isHeld = false;

  constructor(play: Play, round: Round, moons: Moons) {
    [this.#play, this.#round, this.#moons, this.#rings] = [play, round, moons, new Rings(play.glass)];
  }
  get waits(): boolean {
    return this.#now !== null && this.#now.left > 0;
  }
  /** Where it waits, once it is there. */
  get place(): Orb | null {
    return this.#now && this.waits && this.#now.e > 0.95 ? this.#where(this.#now) : null;
  }
  isAt(at: Point): boolean {
    if (!this.#now || this.#now.left <= 0) return false;
    const { x, y, r } = this.#where(this.#now);
    return Math.hypot(at.x - x, at.y - y) < r * 1.12;
  }
  /** Other words have games now. */
  changes(goes: (k: number) => number): void {
    for (const own of [this.#now, this.#before]) if (own) own.k = goes(own.k);
    if (this.#looked >= 0) this.#looked = goes(this.#looked);
  }
  /** It is caught. Gives which word that is, and from where it goes on. */
  catches(): { k: number; from: Orb } | null {
    const own = this.#now;
    this.#now = null;
    return own && { k: own.k, from: this.#where(own) };
  }

  #offers(k: number): void {
    const { wide, tall, isPhone } = this.#play;
    const { s } = this.#round.look;
    const { here } = this.#moons;
    if (this.#moons.has(k)) return;
    const right = here.filter(({ wish }) => wish.x > wide / 2).length;
    const isRight = right * 2 <= here.length;
    const isTaken = here.some(({ wish }) => wish.x > wide / 2 === isRight);
    // A phone has it where the thumb is.
    const at = isPhone ? { x: wide - 62 * s, y: tall - 118 * s, r: 40 * s } : { x: wide * (isRight ? 0.885 : 0.115), y: Math.max(HEAD + 128 * s, tall * (isTaken ? 0.42 : 0.25)), r: 84 * s };
    [this.#before, this.#now] = [this.#now, { ...at, k, e: 0, left: 1, seen: 0, isOver: false }];
    this.#play.moments.tell({ what: "offered", at: { x: at.x, y: at.y }, areas: [this.#round.words[k]!.area] });
  }
  /** In a bow from its word to where it waits. */
  #where({ k, x, y, r, e }: Trace): Orb {
    const from = this.#round.wordSpot(k);
    const t = this.#play.calm ? 1 : smooth(0, 1, e);
    return { x: from.x + (x - from.x) * t, y: from.y + (y - from.y) * t - Math.sin(Math.PI * t) * 60 * this.#round.look.s, r: r * (0.4 + 0.6 * t) };
  }

  /** `to` is the height that somebody goes to. `isAside` while something else has the sky: a moon that is open, or wheels that the die turns. */
  draw(now: number, since: number, { to, isAside }: { to: number; isAside: boolean }): void {
    this.#rings.begin();
    this.#follows(to, isAside);
    const before = this.#before;
    if (before && (before.seen -= since / 220) > 0) this.#shows(before, now);
    else this.#before = null;
    const own = this.#now;
    if (!own) return;
    const { calm, pointer } = this.#play;
    own.isOver = pointer !== null && !this.isHeld && this.isAt(pointer);
    own.e = calm ? 1 : own.e + (1 - own.e) * (1 - Math.exp(-since / 260));
    // It waits for whoever is on the way to it.
    if (!own.isOver && !this.isHeld && own.e > 0.9) own.left -= since / LASTS;
    const isGoing = own.left <= 0 || isAside;
    own.seen += ((isGoing ? 0 : 1) - own.seen) * (1 - Math.exp(-since / (isGoing ? 90 : 160)));
    if (isGoing && own.seen < 0.02) this.#now = null;
    else this.#shows(own, now);
  }
  #follows(to: number, isAside: boolean): void {
    const { z } = this.#round.look;
    if (!isAside && z > INSIDE) this.#looked = this.#round.center;
    else if (this.#looked >= 0 && z < LEFT) {
      if (to < LEFT && !isAside) this.#offers(this.#looked);
      this.#looked = -1;
    }
  }

  #shows(own: Trace, now: number): void {
    const { glass, isPhone, secrets } = this.#play;
    const { s } = this.#round.look;
    const { x, y, r } = this.#where(own);
    const word = this.#round.words[own.k]!;
    const tint = colorOf(word.area);
    const big = r * (own.isOver ? 1.06 : 1);
    glass.shape(x, y, big * 2, big * 2, { color: [0.075, 0.055, 0.11], alpha: 0.72 * own.seen, round: 999 });
    drawBall(this.#play, this.#moons.wallOf([word]), { x, y, r: big }, { now, w: big * COVER, alpha: own.seen * (own.isOver ? 0.95 : 0.42), secret: secrets.of([word]) });
    const ring = { x, y, r: big + 3 * s, tint };
    this.#rings.put({ ...ring, half: 0.8 * s, part: 1, alpha: 0.3 * own.seen });
    this.#rings.put({ ...ring, half: 1.6 * s, part: clamp(own.left, 0, 1), alpha: own.seen });
    if (isPhone) return this.#says(own, word.text, { x, y, r: big });
    const size = fitted(this.#play, word.text, r * 2.2, 32 * s);
    glass.say(word.text, x, y - big - size * 0.62 - 9 * s, size, { bend: 1 / (big + size), color: tint, alpha: own.seen * (own.isOver ? 1 : 0.8), halo: 0.9 });
  }
  #says({ k, seen }: Trace, text: string, { x, y, r }: Orb): void {
    const { glass, wide } = this.#play;
    const { s } = this.#round.look;
    const lines = broken(this.#play, text, 14 * s, 112 * s);
    const half = Math.max(...lines.map((line) => glass.measure(line, 14 * s))) / 2 + 8;
    for (const [at, line] of lines.entries()) glass.say(line, Math.min(x, wide - half), y - r - (13 + (lines.length - 1 - at) * 16) * s, 14 * s, { color: colorOf(this.#round.words[k]!.area), alpha: seen, halo: 0.95 });
  }
}
