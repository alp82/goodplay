import type { Moments } from "./moments.ts";
import { Eyes } from "./paint/veil/eye.ts";
import type { Glass } from "./paint/glass.ts";
import type { Hiding, Seen } from "./paint/veil/painter.ts";
import { clamp, type Hit, type Point } from "./play.ts";
import type { Secrets } from "./secrets.ts";

/** One that opens or closes now. */
interface Item {
  to: 0 | 1;
  /** Goes evenly to `to`, and `e` follows it on a spring, so that it starts and ends softly from any place and speed. */
  aim: number;
  e: number;
  speed: number;
  /** Where the hand touched it, in widths from its middle. */
  tx: number;
  ty: number;
  /** It opens together with all others, in one great flock. */
  isTogether: boolean;
}
/** All of them open or close, as a wave that begins where somebody pressed. */
interface Wave extends Point {
  r: number;
  to: 0 | 1;
  was: (secret: number, game: number) => boolean;
  done: Set<number>;
}
/** An open eye on a cover that somebody has opened, for whoever wants to hide it again. */
interface Corner extends Point {
  key: number;
  at: number;
}
/** One cover takes that many seconds, and one of the great flock that many. How closely it follows, with movement and without. */
const [TAKES, TAKES_TOGETHER, TAKES_CALM] = [1.5, 1.9, 0.2];
const [STIFF, STIFF_CALM] = [11, 40];
/** The great flock needs that many seconds to leave, and to come back. */
const [LEAVES, RETURNS] = [3.5, 2.7];
/** Pressed twice by habit means once, within so many milliseconds. */
const HABIT = 320;
/** So near to the eye on a cover is still on it, and so long after it was drawn it is still there. */
const [ON_EYE, STAYS] = [24, 60];
const keyOf = (secret: number, game: number) => secret * 65536 + game;

/** Starlings sit on the covers that would give a story away. A press lifts them off one of them, and "Show all" off all. What was seen stays so for this visit. */
export class Veil implements Hiding {
  readonly calm: boolean;
  readonly hand = { x: 0, y: 0, is: 0, fast: 0 };
  readonly #secrets: Secrets;
  readonly #moments: Moments;
  readonly #eyes: Eyes;
  readonly #items = new Map<number, Item>();
  #wave: Wave | null = null;
  readonly #flock = { at: 0, aim: 0, speed: 0, to: 0 as 0 | 1 };
  /** Where the hand really is. The one that the birds see follows it. */
  readonly #touch = { x: 0, y: 0, is: 0, vx: 0, vy: 0 };
  /** The hand is on the cover that the keys are on. */
  #isKey = false;
  #isHeld = false;
  #pressed = 0;
  #now = 0;
  #corners: Corner[] = [];

  constructor({ secrets, moments, glass, calm }: { secrets: Secrets; moments: Moments; glass: Glass; calm: boolean }) {
    [this.#secrets, this.#moments, this.calm, this.#eyes] = [secrets, moments, calm, new Eyes(glass)];
  }
  get flock(): number {
    return this.#flock.at;
  }

  // --- Which are open.
  /** Whether its name may be told: not before most of it can be seen. */
  isTold(secret: number, game: number): boolean {
    const item = this.#items.get(keyOf(secret, game));
    return item ? item.e > (item.isTogether ? 0.45 : 0.8) : !this.#secrets.isShut(secret, game);
  }
  get isAllSeen(): boolean {
    return this.#secrets.isAllSeen;
  }
  #item(secret: number, game: number, { tx, ty, isTogether }: { tx: number; ty: number; isTogether: boolean }): Item {
    const key = keyOf(secret, game);
    let item = this.#items.get(key);
    if (item) return item;
    const at = this.#secrets.isShut(secret, game) ? 0 : 1;
    this.#items.set(key, (item = { to: at, aim: at, e: at, speed: 0, tx, ty, isTogether }));
    return item;
  }
  #toggle({ secret = 0, game, x, y, w, turn = 0 }: Hit): void {
    const to = this.#secrets.isShut(secret, game) ? 1 : 0;
    const from = this.#isKey ? { x, y } : this.#touch;
    const [c, s, dx, dy] = [Math.cos(turn), Math.sin(turn), (from.x - x) / w, (from.y - y) / w];
    this.#item(secret, game, { tx: clamp(dx * c + dy * s, -0.5, 0.5), ty: clamp(dy * c - dx * s, -0.66, 0.66), isTogether: false }).to = to;
    this.#secrets.set(secret, game, to === 1);
    if (to === 1) this.#moments.tell({ what: "lifted", at: { x, y } });
  }
  /** Whether the press was for the birds. False on one that is open, where it means the game. */
  press(hit: Hit): boolean {
    const { secret = 0, game } = hit;
    if (secret === 0) return false;
    const key = keyOf(secret, game);
    if (!this.#isKey && this.#corners.some((corner) => corner.key === key && this.#isOnEye(corner))) {
      this.#toggle(hit);
      return true;
    }
    if (this.#items.has(key) && this.#now - this.#pressed < HABIT) return true;
    if (this.isTold(secret, game) && !this.#secrets.isShut(secret, game)) return false;
    this.#pressed = this.#now;
    this.#toggle(hit);
    return true;
  }
  /** All covers of all words, as one wave from there, and all of them back with the next press. */
  all({ x, y }: Point): void {
    const to = this.isAllSeen ? 0 : 1;
    // It goes on from where it is, and begins anew when none of it is in sight any more.
    const isFlying = [...this.#items.values()].some(({ isTogether }) => isTogether);
    if (!isFlying) Object.assign(this.#flock, { at: 1 - to, aim: 1 - to, speed: 0 });
    this.#flock.to = to;
    this.#wave = { x, y, r: 0, to, was: this.#secrets.setAll(to === 1), done: new Set() };
    this.#moments.tell({ what: "lifted", at: { x, y } });
  }

  // --- The hand.
  point(at: Point | null, isFinger = false): void {
    this.#isKey = false;
    this.#moves(at, isFinger);
  }
  #moves(at: Point | null, isFinger = false): void {
    const { hand } = this;
    this.#touch.is = at ? 1 : 0;
    if (!at) return;
    [this.#touch.x, this.#touch.y] = [at.x, at.y];
    if (hand.is < 0.05 || (isFinger && hand.is < 0.3)) [hand.x, hand.y] = [at.x, at.y];
  }
  /** A key was pressed: from now on the hand is on what the keys are on, until a pointer moves. */
  keyed(): void {
    this.#isKey = true;
  }
  near(at: Point | null): void {
    if (this.#isKey) this.#moves(at);
  }

  // --- Every picture.
  /** Before anything is put. `far` is how far a wave has to go. */
  tick(now: number, since: number, far: { wide: number; deep: number }): void {
    this.#now = now;
    const s = since / 1000;
    this.#follows(since);
    const wave = this.#wave;
    if (wave) {
      wave.r += (440 + far.wide * 0.8) * s * (this.calm ? 8 : 1);
      if (wave.r > far.wide + far.deep) this.#wave = null;
    }
    const flock = this.#flock;
    const [flown, h] = [s / (flock.to ? LEAVES : RETURNS), Math.min(s, 0.02)];
    flock.aim += clamp(flock.to - flock.aim, -flown, flown);
    flock.speed += (100 * (flock.aim - flock.at) - 20 * flock.speed) * h;
    flock.at += flock.speed * h;
    if (this.#items.size === 0 && !this.#wave) flock.at = flock.aim = flock.to;
    for (const [key, item] of this.#items) if (this.#moved(item, since)) this.#items.delete(key);
  }
  #follows(since: number): void {
    const s = since / 1000;
    const [hand, touch] = [this.hand, this.#touch];
    const by = 1 - Math.exp(-since / 55);
    const [x, y] = [(touch.x - hand.x) * by, (touch.y - hand.y) * by];
    [hand.x, hand.y] = [hand.x + x, hand.y + y];
    if (s > 0) [touch.vx, touch.vy] = [touch.vx + (x / s - touch.vx) * by, touch.vy + (y / s - touch.vy) * by];
    hand.is += (touch.is - hand.is) * (1 - Math.exp(-since / 170));
    hand.fast = Math.min(1, Math.hypot(touch.vx, touch.vy) / 1400);
  }
  /** True when it has come to rest. */
  #moved(item: Item, since: number): boolean {
    const s = since / 1000;
    // One of the great flock stays with it until all are out of sight.
    const isWith = item.isTogether && !this.calm;
    const to = isWith && item.to === 1 && this.#flock.at < 0.99 ? 0.99 : item.to;
    const by = s / (this.calm ? TAKES_CALM : isWith ? TAKES_TOGETHER : TAKES);
    const stiff = this.calm ? STIFF_CALM : STIFF;
    item.aim += clamp(to - item.aim, -by, by);
    const steps = Math.max(1, Math.ceil(since / 6));
    const h = s / steps;
    for (let k = 0; k < steps; k += 1) {
      item.speed += (stiff * stiff * (item.aim - item.e) - 2 * stiff * item.speed) * h;
      item.e += item.speed * h;
    }
    return item.aim === item.to && Math.abs(item.e - item.to) < 0.0012 && Math.abs(item.speed) < 0.012;
  }
  /** Asked for each cover that is put. */
  openness(secret: number, game: number, seen: Seen): number {
    const { hand } = this;
    this.#isHeld = hand.is > 0.002 && Math.abs(hand.x - seen.x) < seen.w * 1.25 && Math.abs(hand.y - seen.y) < seen.w * 1.45;
    const key = keyOf(secret, game);
    const wave = this.#wave;
    if (wave && !wave.done.has(key)) {
      const was = wave.was(secret, game) ? 1 : 0;
      const [dx, dy] = [wave.x - seen.x, wave.y - seen.y];
      if (Math.hypot(dx, dy) > wave.r) return this.#items.get(key)?.e ?? was;
      wave.done.add(key);
      if (was !== wave.to || this.#items.has(key)) {
        const item = this.#item(secret, game, { tx: clamp(dx / seen.w, -0.5, 0.5), ty: clamp(dy / seen.w, -0.66, 0.66), isTogether: true });
        if (item.aim === item.to && item.speed === 0) [item.aim, item.e] = [was, was];
        item.to = wave.to;
        return Math.min(0.9999, item.e);
      }
    }
    const item = this.#items.get(key);
    return item ? Math.min(0.9999, item.e) : this.#secrets.isShut(secret, game) ? 0 : 1;
  }
  write(data: Float32Array, at: number, secret: number, game: number): void {
    const item = this.#items.get(keyOf(secret, game));
    data[at] = item ? item.e : 0;
    // Its own number, and behind it whether it leaves with all others, and whether a hand is near.
    data[at + 1] = ((game * 0.61803398875) % 1) * 0.998 + 0.001 + (this.calm ? 0 : (item?.isTogether ? 2 : 0) + (this.#isHeld ? 4 : 0));
    [data[at + 2], data[at + 3]] = [item?.tx ?? 0, item?.ty ?? 0];
  }

  // --- Eyes.
  /** Where an eye looks that stands there: after the hand. */
  gaze({ x, y }: Point): [x: number, y: number] {
    const { hand } = this;
    const far = Math.hypot(hand.x - x, hand.y - y) + 60;
    return [((hand.x - x) / far) * hand.is, ((hand.y - y) / far) * hand.is];
  }
  get eyes(): Eyes {
    return this.#eyes;
  }
  #isOnEye({ x, y, at }: Corner): boolean {
    return this.#now - at < STAYS && Math.hypot(this.#touch.x - x, this.#touch.y - y) < ON_EYE;
  }
  /** On an open cover under the hand, and for fingers on each: an open eye that hides it again. */
  corner({ secret = 0, game, x, y, w, turn = 0 }: Hit): void {
    if (secret === 0 || !this.isTold(secret, game)) return;
    const size = clamp(w * 0.13, 20, 30);
    const [dx, dy, c, s] = [w / 2 - size * 0.85, -w / 1.5 + size * 0.75, Math.cos(turn), Math.sin(turn)];
    const own: Corner = { x: x + dx * c - dy * s, y: y + dx * s + dy * c, key: keyOf(secret, game), at: this.#now };
    this.#corners = [...this.#corners.filter(({ key, at }) => key !== own.key && this.#now - at < STAYS), own];
    const isOver = !this.#isKey && this.#isOnEye(own);
    this.#eyes.put({ ...own, size, turn, color: [1, 1, 1], alpha: isOver ? 1 : 0.85, open: isOver ? 0.45 : 1, gaze: this.gaze(own) });
  }
}
