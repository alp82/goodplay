import { clamp, type Point } from "../play.ts";
import { type Body, type Form, type Group, type Held, mean, type Pair, spring, squeeze, turnTo } from "./body.ts";

/** What the forces have to know of all others. */
export interface Field<T> {
  held: Held<T> | null;
  readonly form: Form;
  /** From how far on they pull, in lengths of their size, and how far one has to pull them apart: 1 is as far as they stretch by themselves. */
  readonly range: number;
  readonly tear: number;
  far(group: Group<T>): number;
  apart(group: Group<T>, body: Body<T>): number;
  shared(pair: Pair<T>): number | null;
  /** They touch, and become one. */
  meet(pair: Pair<T>): void;
  /** One comes off, that way. */
  off(body: Body<T>, dx: number, dy: number): void;
  slots(group: Group<T>): void;
}
/** Two of them, how far apart they are, and which way the second one lies. */
interface Between<T> {
  pair: Pair<T>;
  dist: number;
  gap: number;
  r: number;
  nx: number;
  ny: number;
  h: number;
  isHand: boolean;
}

/** Who is one with others is pulled as one. */
function pull<T>(body: Body<T>, ax: number, ay: number, h: number): void {
  const all: { vx: number; vy: number }[] = body.group ? [body.group, ...body.group.list] : [body];
  const many = body.group?.list.length ?? 1;
  for (const one of all) [one.vx, one.vy] = [one.vx + (ax * h) / many, one.vy + (ay * h) / many];
}
/** Both, each as much as the other one weighs. More than 0 pulls them together. */
function draw<T>({ pair: { a, b }, nx, ny, h }: Between<T>, much: number): void {
  const [ma, mb] = [a.mass / (a.mass + b.mass), b.mass / (a.mass + b.mass)];
  pull(a, nx * much * mb * 2, ny * much * mb * 2, h);
  pull(b, -nx * much * ma * 2, -ny * much * ma * 2, h);
}

/** What goes on between two of them for a moment. True when they have just become one. */
export function between<T>(field: Field<T>, pair: Pair<T>, h: number): boolean {
  const { a, b } = pair;
  const { held } = field;
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const dist = Math.hypot(dx, dy) || 1;
  pair.gap = dist - a.r - b.r;
  const isHand = held !== null && [a, b].some((one) => held.body === one || (held.group !== null && held.group === one.group));
  const now: Between<T> = { pair, dist, gap: pair.gap, r: (a.size + b.size) / 2, nx: dx / dist, ny: dy / dist, h, isHand };
  let soft = 0;
  if (a.group !== null && a.group === b.group) soft = within(field, now, a.group);
  else {
    const flows = apart(field, now);
    if (flows === null) return true;
    soft = flows;
  }
  const w = soft > pair.k ? 26 : 12;
  pair.vk += (w * w * (soft - pair.k) - 2 * w * pair.vk) * h;
  pair.k = Math.max(0, pair.k + pair.vk * h);
  return false;
}

/** The more it is stretched the less there is between them. And however fast they come, none goes through the other: each stays on its side. */
function within<T>(field: Field<T>, { pair: { a, b }, dist, r, nx, ny, h }: Between<T>, group: Group<T>): number {
  const least = 2 * field.far(group) * (group.list.length === 2 ? 0.66 : 0.5) + 0.5 * r * (1 - Math.min(1, group.e));
  if (dist < least) {
    const by = (1500 * (least - dist) - 34 * Math.min(0, (b.vx - a.vx) * nx + (b.vy - a.vy) * ny)) * h * 0.5;
    [a.vx, a.vy, b.vx, b.vy] = [a.vx - nx * by, a.vy - ny * by, b.vx + nx * by, b.vy + ny * by];
  }
  return field.form.soft * r * (1 - 0.62 * group.strain);
}

/** Those that share something pull on each other, and all others push each other away. Gives how far they flow into each other, or null when they met. */
function apart<T>(field: Field<T>, now: Between<T>): number | null {
  const { pair, gap, r, h, isHand } = now;
  pair.tease = Math.max(0, pair.tease - h);
  const near = clamp(1 - gap / (field.range * r), 0, 1);
  const shared = near > 0 || pair.isFalling ? field.shared(pair) : pair.shared;
  if (pair.isShy) {
    // The hand that parted them can bring them together again: it only has to come back a little.
    pair.most = Math.max(pair.most, gap);
    if (gap > 0.36 * r && (!isHand || gap < pair.most - 0.3 * r)) pair.isShy = false;
  }
  if (shared === 0 || pair.isShy) {
    pair.isFalling = false;
    pushAway(now);
    return 0;
  }
  if (!pair.isFalling && !isHand && pair.tease === 0) return 0;
  const show = reachOut(now, near);
  if (gap < 0.26 * r && (isHand || pair.isFalling) && shared !== null) {
    field.meet(pair);
    return null;
  }
  return Math.min(1.7 * show * r, 1.8 * Math.max(0, gap));
}

/** Like the same poles of two magnets. */
function pushAway<T>(now: Between<T>): void {
  const { pair, gap, r, nx, ny, h, isHand } = now;
  const close = clamp(1 - gap / ((pair.isShy ? 0.4 : 0.8) * r), 0, 1.4);
  if (close === 0 || (!isHand && !pair.isShy && gap >= 0.2 * r)) return;
  draw(now, -r * (pair.isShy ? 30 : 130) * close * close);
  if (!pair.isShy) for (const one of [pair.a, pair.b]) squeeze(one, nx, ny, -120 * close * close * h);
}

/** They pull on each other, and grow longer towards each other. Gives how much that shows, from 0 to 1. */
function reachOut<T>(now: Between<T>, near: number): number {
  const { pair, gap, r, nx, ny, h, isHand } = now;
  const { a, b } = pair;
  const tease = Math.sin((Math.PI * pair.tease) / 1.5) ** 2;
  draw(now, pair.isFalling ? r * (14 + 176 * near * near) : isHand ? r * 235 * near ** 4 : r * 30 * tease);
  const isFree = pair.isFalling && !isHand;
  if (isFree) {
    // What goes past the other one is slowed, so that it always arrives.
    const side = (a.vx - b.vx) * ny + (b.vy - a.vy) * nx;
    const by = side * (1 - Math.exp(-5 * h)) * 0.5;
    [a.vx, a.vy, b.vx, b.vy] = [a.vx - ny * by, a.vy + nx * by, b.vx + ny * by, b.vy - nx * by];
  }
  const show = pair.tease > 0 && !isHand && !isFree ? 0.75 * tease : pair.isFalling ? Math.max(near ** 1.5, 0.15) : near ** 1.5;
  for (const [one, way] of [[a, 1], [b, -1]] as const) {
    one.px += (nx * way * show - one.px) * 0.08;
    one.py += (ny * way * show - one.py) * 0.08;
    squeeze(one, nx, ny, 60 * show * h);
    const reach = Math.min(0.5 * show * r, 0.44 * Math.max(0, gap));
    if (reach <= 0.02 * r) continue;
    [one.tx, one.ty] = [nx * way, ny * way];
    // Out of the way of the spring that pulls it back.
    one.vt += (1500 * (reach - one.tip) - 40 * one.vt) * h;
  }
  return show;
}

/** Somebody pulls at one of them. True when it came off. */
export function strain<T>(field: Field<T>, held: Held<T>, { group, body }: { group: Group<T>; body: Body<T> }, h: number): boolean {
  const others = group.list.filter((one) => one !== body);
  const [ox, oy, r] = [mean(others, "x"), mean(others, "y"), mean(group.list, "size")];
  const near = field.apart(group, body);
  // Without a hand it goes straight out, faster and faster.
  if (held.isGhost) {
    const [gx, gy] = [body.x - ox, body.y - oy];
    const go = (r * (3.2 + 7 * group.strain) * h) / (Math.hypot(gx, gy) || 1);
    held.at.x += gx * go;
    held.at.y += gy * go;
  }
  const [hx, hy] = [held.at.x + held.off.x, held.at.y + held.off.y];
  let far = Math.hypot(hx - held.anchor.x, hy - held.anchor.y) || 1;
  const [dx, dy] = [(hx - held.anchor.x) / far, (hy - held.anchor.y) / far];
  // Whoever pushes instead of pulling takes the others along.
  if (far < near * 0.8) {
    far = near * 0.8;
    held.anchor = { x: hx - dx * far, y: hy - dy * far };
  }
  const breaks = near + Math.max(2.12 * r - near, 0.86 * r) * field.tear;
  const out = Math.max(0, (body.vx * dx + body.vy * dy) / r);
  const wants = Math.max(0, (far - near) / (breaks - near)) + (held.isGhost ? 0 : Math.min(0.25, out * 0.018));
  group.strain += (Math.min(wants, 1.15) - group.strain) * (1 - Math.exp(-26 * h));
  if (group.strain > 1 && far > near + 0.4 * r) {
    if (held.isGhost) field.held = null;
    field.off(body, dx, dy);
    return true;
  }
  spring(body, { x: hx, y: hy }, { w: 30, soft: 0.9, h });
  follow(field, { group, body, others, anchor: held.anchor }, { dx, dy, by: Math.max(0, far - near) * 0.16, h });
  // What is pulled grows long.
  for (const one of group.list) {
    squeeze(one, dx, dy, 135 * group.strain * h);
    const way = one === body ? -1 : 1;
    [one.tx, one.ty] = [dx * way, dy * way];
    one.vt += (1500 * (0.55 * r * clamp(group.strain, 0, 1) ** 3 - one.tip) - 50 * one.vt) * h;
  }
  if (!held.isGhost && Math.abs(group.turn) > Math.PI / 2 + 0.2) field.slots(group);
  return false;
}
/** The others give way a little, and keep their places among themselves. */
function follow<T>(field: Field<T>, { group, body, others, anchor }: { group: Group<T>; body: Body<T>; others: Body<T>[]; anchor: Point }, { dx, dy, by, h }: { dx: number; dy: number; by: number; h: number }): void {
  const [mx, my] = [others.reduce((sum, { slot }) => sum + Math.cos(slot), 0) / others.length, others.reduce((sum, { slot }) => sum + Math.sin(slot), 0) / others.length];
  group.turn = turnTo(Math.atan2(dy, dx) - Math.atan2(Math.sin(body.slot) - my, Math.cos(body.slot) - mx));
  group.vt = 0;
  const [c, s, each] = [Math.cos(group.turn), Math.sin(group.turn), field.far(group)];
  for (const one of others) {
    const [sx, sy] = [(Math.cos(one.slot) - mx) * each, (Math.sin(one.slot) - my) * each];
    spring(one, { x: anchor.x + dx * by + sx * c - sy * s, y: anchor.y + dy * by + sx * s + sy * c }, { w: 14, soft: 0.32, h });
  }
}
