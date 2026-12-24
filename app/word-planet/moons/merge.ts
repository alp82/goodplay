import { clamp, type Point } from "../play.ts";
import { type Body, bodyOf, type Form, goes, type Group, type Held, mean, type Pair, sizeOfMany, spring, squeeze, turnTo, wobble } from "./body.ts";
import { between, type Field, strain } from "./forces.ts";

/** What a contact leaves behind: a wave through the skin of both. */
export interface Wave extends Point {
  age: number;
  much: number;
  r: number;
}
/** And what is left where a thread tore. */
export interface Torn extends Point {
  age: number;
  r: number;
  turn: number;
}
/** Seconds of each step. */
const STEP = 0.004;
/** So long a wave can be seen, in seconds. */
const LASTS = 1.6;

export interface Options<T> {
  /** How many games all of these have, or null while nobody knows. */
  count: (list: T[]) => number | null;
  calm: boolean;
  /** Something was touched or came off. */
  felt: (what: "joined" | "parted", at: Point) => void;
  form: Form;
  range: number;
  tear: number;
}

/**
 * Moons are soft and pull on each other. Here is only how they move, nothing is drawn.
 * Everything is a spring or a force, so a hand can come in at any moment: it goes on from where it is and as fast as it was.
 *
 *   merge.add(moon, { x, y, size, mass })             merge.remove(moon)
 *   merge.rest(moon, { x, y }, size)                  where it (or all it is joined with) wants to be
 *   merge.grab(moon, at)     merge.move(at)           merge.release()
 *   merge.fall(a, b)         merge.part(moon)         the same without a hand
 *   merge.tick(milliseconds)
 */
export class Merge<T> implements Field<T> {
  readonly bodies: Body<T>[] = [];
  readonly groups: Group<T>[] = [];
  pairs: Pair<T>[] = [];
  readonly waves: Wave[] = [];
  readonly torn: Torn[] = [];
  readonly form: Form;
  readonly range: number;
  readonly tear: number;
  held: Held<T> | null = null;
  /** Another number after every change of who is one with whom. */
  stamp = 0;
  readonly #count: Options<T>["count"];
  readonly #felt: Options<T>["felt"];
  readonly #calm: boolean;
  #left = 0;

  constructor({ count, calm, felt, form, range, tear }: Options<T>) {
    [this.#count, this.#calm, this.#felt, this.form, this.range, this.tear] = [count, calm, felt, form, range, tear];
  }

  // --- Who is there.
  body(own: T): Body<T> | null {
    return this.bodies.find((body) => body.own === own) ?? null;
  }
  add(own: T, at: Point & { size: number; mass: number }): Body<T> {
    const body = bodyOf(own, at);
    for (const other of this.bodies) this.pairs.push({ a: other, b: body, k: 0, vk: 0, shared: null, stamp: -1, isFalling: false, isShy: false, tease: 0, gap: Infinity, most: 0 });
    this.bodies.push(body);
    return body;
  }
  remove(own: T): void {
    const body = this.body(own);
    if (!body) return;
    if (this.held?.body === body) this.held = null;
    this.#leave(body);
    this.bodies.splice(this.bodies.indexOf(body), 1);
    this.pairs = this.pairs.filter(({ a, b }) => a !== body && b !== body);
  }
  rest(own: T, at: Point, size: number): void {
    const body = this.body(own);
    if (!body) return;
    body.size = size;
    Object.assign((body.group ?? body).rest, { x: at.x, y: at.y });
  }
  between(a: Body<T>, b: Body<T>): Pair<T> {
    return this.pairs.find((pair) => (pair.a === a && pair.b === b) || (pair.a === b && pair.b === a))!;
  }
  /** What everybody around these two shares, so that a third one only joins where something is left. */
  shared(pair: Pair<T>): number | null {
    if (pair.shared === null || pair.stamp !== this.stamp) {
      pair.stamp = this.stamp;
      pair.shared = this.#count([...new Set([...(pair.a.group?.list ?? [pair.a]), ...(pair.b.group?.list ?? [pair.b])])].map(({ own }) => own));
    }
    return pair.shared;
  }

  // --- A hand.
  grab(own: T, at: Point, isWhole = false): void {
    const body = this.body(own);
    if (!body) return;
    const { group } = body;
    const what = isWhole && group ? group : body;
    for (const pair of this.pairs) if (pair.a === body || pair.b === body) pair.isFalling = false;
    this.held = { body: what === body ? body : null, group: what === group ? group : null, at: { ...at }, off: { x: what.x - at.x, y: what.y - at.y }, from: { ...at }, anchor: { x: 0, y: 0 }, isGhost: false };
    if (what === body && group) this.#anchor(this.held, group, body);
  }
  #anchor(held: Held<T>, group: Group<T>, body: Body<T>): void {
    const others = group.list.filter((one) => one !== body);
    held.anchor = { x: mean(others, "x"), y: mean(others, "y") };
    held.from = { ...held.at };
  }
  move(at: Point): void {
    if (this.held && !this.held.isGhost) this.held.at = { x: at.x, y: at.y };
  }
  /** Whoever is let go near another one falls into it, also when it is only thrown towards it. */
  release(): void {
    const { held } = this;
    this.held = null;
    if (!held?.body || held.body.group) return;
    const { body } = held;
    let [least, best]: [number, Pair<T> | null] = [Infinity, null];
    for (const pair of this.pairs) {
      const other = pair.a === body ? pair.b : pair.b === body ? pair.a : null;
      if (!other || pair.isShy || this.shared(pair) === 0) continue;
      const r = (body.r + other.r) / 2;
      const gap = (x: number, y: number) => (Math.hypot(x - other.x, y - other.y) - body.r - other.r) / r;
      let near = gap(body.x, body.y) - 0.2;
      for (let t = 0.04; t <= 0.4; t += 0.04) near = Math.min(near, gap(body.x + body.vx * t, body.y + body.vy * t) + t * 0.6);
      if (near < this.range * 0.85 && near < least) [least, best] = [near, pair];
    }
    if (best) best.isFalling = true;
  }
  /** These two and no others, once it is known that they share something. */
  fall(a: T, b: T): boolean {
    const [one, two] = [this.body(a), this.body(b)];
    if (!one || !two) return false;
    const pair = this.between(one, two);
    return (pair.isFalling = (this.shared(pair) ?? 0) > 0);
  }
  /** Comes off as if somebody pulled at it. */
  part(own: T): void {
    const body = this.body(own);
    if (!body?.group || this.held) return;
    if (this.#calm) return this.off(body, 0, 0);
    this.held = { body, group: null, at: { x: body.x, y: body.y }, off: { x: 0, y: 0 }, from: { x: body.x, y: body.y }, anchor: { x: 0, y: 0 }, isGhost: true };
    this.#anchor(this.held, body.group, body);
  }
  /** Makes these one at once, without a way there. */
  join(list: T[]): void {
    const bodies = list.flatMap((own) => this.body(own) ?? []);
    if (bodies.length < 2 || (bodies[0]!.group !== null && bodies.every(({ group }) => group === bodies[0]!.group))) return;
    const group = this.#one(bodies);
    [group.e, group.ve, group.flare, group.age] = [1, 0, 0, 1];
    this.#place(group, 1);
  }
  /** Shows once that two could become one. */
  tease(a: T, b: T): void {
    const [one, two] = [this.body(a), this.body(b)];
    if (one && two && !this.#calm) this.between(one, two).tease = 1.5;
  }

  // --- Becoming one, and two again.
  #one(bodies: Body<T>[]): Group<T> {
    const list = [...new Set(bodies.flatMap((body) => body.group?.list ?? [body]))];
    const old = new Set(bodies.flatMap(({ group }) => group ?? []));
    for (const group of old) this.groups.splice(this.groups.indexOf(group), 1);
    const [x, y] = [mean(list, "x"), mean(list, "y")];
    const all = list.reduce((sum, { mass }) => sum + mass, 0);
    const heavy = (key: "vx" | "vy") => (0.5 * list.reduce((sum, body) => sum + body[key] * body.mass, 0)) / all;
    const count = this.#count(list.map(({ own }) => own));
    const group: Group<T> = { list, x, y, vx: heavy("vx"), vy: heavy("vy"), rest: { x, y }, e: old.size > 0 ? 0.25 : 0, ve: 0, age: 0, size: sizeOfMany(count ?? 60), count, turn: 0, vt: 0, q1: 0, q2: 0, p1: 0, p2: 0, lx: 0, ly: 0, ux: 0, uy: 0, strain: 0, flare: 1 };
    for (const body of list) body.group = group;
    for (const pair of this.pairs) if (list.includes(pair.a) && list.includes(pair.b)) [pair.isFalling, pair.isShy, pair.tease] = [false, false, 0];
    this.groups.push(group);
    this.stamp += 1;
    this.slots(group);
    return group;
  }
  /** Everybody gets the place that is nearest to where it comes from, and the rest is a turn that swings out. */
  slots(group: Group<T>): void {
    const { list } = group;
    const n = list.length;
    const [x, y] = [mean(list, "x"), mean(list, "y")];
    const order = list.map((body) => ({ body, at: Math.atan2(body.y - y, body.x - x) })).toSorted((a, b) => a.at - b.at);
    // Two lie side by side. Of three one is above, so that every name has air.
    const first = n === 2 ? 0 : -Math.PI / 2;
    let [best, least, way] = [0, Infinity, 0];
    for (let shift = 0; shift < n; shift += 1) {
      const off = order.map(({ at }, k) => turnTo(at - first - ((k + shift) * 2 * Math.PI) / n));
      const middle = Math.atan2(off.reduce((sum, a) => sum + Math.sin(a), 0), off.reduce((sum, a) => sum + Math.cos(a), 0));
      if (Math.abs(middle) < least) [best, least, way] = [shift, Math.abs(middle), middle];
    }
    for (const [k, { body }] of order.entries()) body.slot = first + ((k + best) * 2 * Math.PI) / n;
    group.turn = way;
  }
  /** How far each of them stands from the middle. */
  far(group: Group<T>): number {
    const r = mean(group.list, "size");
    return this.form.far(group.size * r, r, group.list.length);
  }
  /** How far one lies from the middle of the others when all is at rest. */
  apart(group: Group<T>, body: Body<T>): number {
    const others = group.list.filter((one) => one !== body);
    const middle = (of: (turn: number) => number) => others.reduce((sum, { slot }) => sum + of(slot), 0) / others.length;
    return Math.hypot(Math.cos(body.slot) - middle(Math.cos), Math.sin(body.slot) - middle(Math.sin)) * this.far(group);
  }
  #place(group: Group<T>, much: number): void {
    const far = this.far(group);
    for (const body of group.list) {
      const [x, y] = [group.x + Math.cos(body.slot + group.turn) * far, group.y + Math.sin(body.slot + group.turn) * far];
      [body.x, body.y] = [body.x + (x - body.x) * much, body.y + (y - body.y) * much];
    }
  }
  /** Out of its group without any push. */
  #leave(body: Body<T>): void {
    const { group } = body;
    if (!group) return;
    this.stamp += 1;
    body.group = null;
    body.rest = { x: body.x, y: body.y };
    group.list.splice(group.list.indexOf(body), 1);
    if (this.held?.group === group && group.list.length < 2) this.held = null;
    if (group.list.length > 1) {
      group.count = this.#count(group.list.map(({ own }) => own));
      [group.e, group.age, group.strain] = [Math.min(group.e, 0.3), 0, 0];
      return this.slots(group);
    }
    const [last] = group.list;
    if (last) [last.group, last.rest] = [null, { x: last.x, y: last.y }];
    this.groups.splice(this.groups.indexOf(group), 1);
  }
  off(body: Body<T>, dx: number, dy: number): void {
    const group = body.group!;
    const others = group.list.filter((one) => one !== body);
    const [x, y, r] = [mean(others, "x"), mean(others, "y"), mean(group.list, "size")];
    // The kick with which a stretched thread lets go.
    for (const one of others) {
      const pair = this.between(body, one);
      [pair.isShy, pair.most] = [true, 0];
      one.vx -= (dx * r * 3.4) / others.length;
      one.vy -= (dy * r * 3.4) / others.length;
      squeeze(one, dx, dy, 3);
      [one.tx, one.ty] = [dx, dy];
    }
    body.vx += dx * r * 3;
    body.vy += dy * r * 3;
    squeeze(body, dx, dy, 3);
    [body.tx, body.ty] = [-dx, -dy];
    const at = { x: (x + body.x) / 2, y: (y + body.y) / 2 };
    if (!this.#calm) this.torn.push({ ...at, age: 0, r, turn: Math.atan2(dy, dx) });
    this.#leave(body);
    this.#felt("parted", at);
  }
  meet({ a, b }: Pair<T>): void {
    const [dx, dy, r] = [b.x - a.x, b.y - a.y, (a.size + b.size) / 2];
    const dist = Math.hypot(dx, dy) || 1;
    const fast = clamp(((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / dist / (r * 9), 0.25, 1);
    const at = { x: a.x + dx * (a.r / (a.r + b.r)), y: a.y + dy * (a.r / (a.r + b.r)) };
    for (const one of [a, b]) squeeze(one, dx / dist, dy / dist, -13 * fast);
    const { held } = this;
    const wasOne = held?.group;
    const group = this.#one([a, b]);
    group.flare = 0.55 + 0.45 * fast;
    [group.x, group.y] = [at.x, at.y];
    this.waves.push({ ...at, age: 0, much: 0.55 + 0.45 * fast, r });
    if (this.waves.length > 2) this.waves.shift();
    if (held?.body) this.#keepsHand(held, group, held.body);
    else if (held && wasOne) {
      held.group = group;
      held.off = { x: group.x - held.at.x, y: group.y - held.at.y };
    }
    this.#felt("joined", at);
  }
  /** The other one comes to the hand, and what the hand does from now on counts from here. */
  #keepsHand(held: Held<T>, group: Group<T>, body: Body<T>): void {
    const others = group.list.filter((one) => one !== body);
    const [ox, oy] = [mean(others, "x") - body.x, mean(others, "y") - body.y];
    const by = this.apart(group, body) / (Math.hypot(ox, oy) || 1);
    held.from = { ...held.at };
    held.anchor = { x: held.at.x + held.off.x + ox * by, y: held.at.y + held.off.y + oy * by };
  }

  // --- Time.
  tick(since: number): void {
    for (const group of this.groups) {
      group.count ??= this.#count(group.list.map(({ own }) => own));
      if (group.count !== null) group.size += (sizeOfMany(group.count) - group.size) * (this.#calm ? 1 : 1 - Math.exp(-since / 120));
    }
    if (this.#calm) return this.#still(since);
    this.#left = Math.min(this.#left + since / 1000, 0.05);
    while (this.#left >= STEP) {
      this.#left -= STEP;
      this.#step(STEP);
    }
    for (const list of [this.waves, this.torn]) for (let k = list.length - 1; k >= 0; k -= 1) if ((list[k]!.age += since / 1000) > LASTS) list.splice(k, 1);
  }
  /** Without movement everybody is where it belongs, and what is one only fades in. */
  #still(since: number): void {
    const { held } = this;
    const slow = 1 - Math.exp(-since / 60);
    const hand = held && { x: held.at.x + held.off.x, y: held.at.y + held.off.y };
    for (const body of this.bodies) {
      body.r = body.size;
      if (!body.group) Object.assign(body, hand && held.body === body ? hand : body.rest);
    }
    for (const group of this.groups) {
      Object.assign(group, hand && held.group === group ? hand : group.rest);
      [group.turn, group.flare, group.age] = [0, 0, group.age + since / 1000];
      group.e += (1 - group.e) * slow;
      this.#place(group, 1);
    }
    for (const pair of this.pairs) {
      const { a, b } = pair;
      const isOne = a.group !== null && a.group === b.group;
      pair.k += ((isOne ? this.form.soft * a.size : 0) - pair.k) * slow;
      if (!isOne && this.#touches(pair)) return this.meet(pair);
    }
    if (!held?.body?.group) return;
    const away = ({ x, y }: Point) => Math.hypot(x - held.anchor.x, y - held.anchor.y);
    if (away(held.at) - away(held.from) > held.body.size * 0.7) this.off(held.body, 0, 0);
  }
  #touches(pair: Pair<T>): boolean {
    const { a, b } = pair;
    const r = (a.size + b.size) / 2;
    pair.gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
    const isHand = this.held?.body === a || this.held?.body === b;
    pair.most = Math.max(pair.most, pair.gap);
    if (pair.gap > 0.1 * r && (!isHand || pair.gap < pair.most - 0.3 * r)) pair.isShy = false;
    const isNear = pair.isFalling || (isHand && pair.gap < -0.1 * r);
    return isNear && !pair.isShy && (this.shared(pair) ?? 0) > 0;
  }

  #step(h: number): void {
    for (const body of this.bodies) {
      [body.px, body.py] = [body.px * 0.97, body.py * 0.97];
      body.vt += (-300 * body.tip - 2 * 0.22 * 17.3 * body.vt) * h;
      body.tip += body.vt * h;
    }
    for (const pair of this.pairs) if (between(this, pair, h)) return;
    for (const group of this.groups) if (this.#moves(group, h)) return;
    for (const body of this.bodies) this.#floats(body, h);
  }
  /** Those that are one. True when one of them came off. */
  #moves(group: Group<T>, h: number): boolean {
    const { held } = this;
    group.age += h;
    const isWhole = held?.group === group;
    const pulled = held?.body?.group === group ? held.body : null;
    const middle = { x: mean(group.list, "x"), y: mean(group.list, "y") };
    const r = mean(group.list, "size");
    const before = { vx: group.vx, vy: group.vy };
    // At first it stays in the seam, between them.
    const young = 1 - Math.exp(-22 * Math.max(0, 1 - group.age / 0.5) * h);
    if (!isWhole) [group.x, group.y] = [group.x + (middle.x - group.x) * young, group.y + (middle.y - group.y) * young];
    if (pulled) spring(group, middle, { w: 24, soft: 1, h });
    else if (isWhole) spring(group, { x: held.at.x + held.off.x, y: held.at.y + held.off.y }, { w: 34, soft: 1, h });
    else spring(group, group.rest, { w: 6.5, soft: 0.82, h });
    goes(group, h);
    if (!pulled) this.#gathers(group, r, h);
    else if (strain(this, group, pulled, h)) return true;
    // The shared world comes out of the seam a moment after the contact.
    const wants = group.age < 0.07 ? 0 : 1 - 0.86 * clamp(group.strain, 0, 1);
    group.ve += (118 * (wants - group.e) - 2 * 0.4 * 10.9 * group.ve) * h;
    group.e = Math.max(0, group.e + group.ve * h);
    group.flare *= Math.exp(-3.4 * h);
    wobble(group, before, r * group.size, h);
    return false;
  }
  /** They come as close as they belong only while the shared world grows between them, and the turn with which they met swings out. */
  #gathers(group: Group<T>, r: number, h: number): void {
    group.vt += (-64 * group.turn - 2 * 0.34 * 8 * group.vt) * h;
    group.turn += group.vt * h;
    group.strain += (0 - group.strain) * (1 - Math.exp(-12 * h));
    const last = this.far(group);
    const far = last + Math.max(0, 0.68 * r - last) * (1 - Math.min(1, group.e));
    const w = 13.5;
    for (const body of group.list) {
      const [tx, ty] = [group.x + Math.cos(body.slot + group.turn) * far, group.y + Math.sin(body.slot + group.turn) * far];
      body.vx += (w * w * (tx - body.x) - 2 * 0.21 * w * (body.vx - group.vx)) * h;
      body.vy += (w * w * (ty - body.y) - 2 * 0.21 * w * (body.vy - group.vy)) * h;
    }
  }
  /** Each one by itself. */
  #floats(body: Body<T>, h: number): void {
    const { held } = this;
    const before = { vx: body.vx, vy: body.vy };
    if (!body.group) {
      if (held?.body === body) spring(body, { x: held.at.x + held.off.x + body.px * body.size * 0.3, y: held.at.y + held.off.y + body.py * body.size * 0.3 }, { w: 38, soft: 1, h });
      else if (!this.pairs.some((pair) => pair.isFalling && (pair.a === body || pair.b === body))) spring(body, body.rest, { w: 7, soft: 0.72, h });
      else [body.vx, body.vy] = [body.vx * Math.exp(-0.9 * h), body.vy * Math.exp(-0.9 * h)];
    }
    goes(body, h);
    const wants = body.size * (1 - 0.07 * (body.group?.strain ?? 0));
    body.vr += (190 * (wants - body.r) - 2 * 0.5 * 13.8 * body.vr) * h;
    body.r = Math.max(1, body.r + body.vr * h);
    wobble(body, before, body.r, h);
  }
}
