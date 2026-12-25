import { clamp } from "../../play.ts";
import type { Sight } from "../../moments.ts";
import { type Part, type Picture, SHEETS, type Sheets } from "./sheets.ts";

/** Where a sign stands, and how large its pixels are. `from` and `to` are the page's head above it and the covers below it. */
export interface Stand {
  x: number;
  y: number;
  cell: number;
  from?: number;
  to?: number;
}
/** A sign that is seen now, and what it does. */
export interface Actor {
  name: string;
  stand: Stand;
  part: Part;
  /** For how long it does that, in milliseconds. */
  t: number;
  /** How far it is from its place, in pixels, and how fast it goes. */
  x: number;
  speed: number;
  /** From how far the wheel pushes it in. */
  from: number;
  /** How much quicker it goes than usual. */
  haste: number;
  /** Whether there is room for it, and how much of it is seen. */
  isShown: boolean;
  seen: number;
  /** How fast it is lifted while it isn't shown, in pixels a millisecond, and how far it is. */
  lift: number;
  lifted: number;
}
/** More than so many are never seen at once. */
const MOST = 8;
/** How wide a sign is with its light, in its own pixels, and how wide that light is, which may lie over an edge. */
export const [WIDE, LIGHT] = [74, 3];
/** How long the wheel pushes one in, in milliseconds. */
const PUSHES = 430;
/** How quickly one is seen, and isn't any more, in milliseconds. */
const [COMES, GOES] = [80, 45];
/** With less of it nobody sees it. */
const LEAST = 0.02;

/** The signs that are seen: how each of them comes, stays and goes. Who has to is up to `sky-sign.ts` and `side-sign.ts`, and `melting.ts` has the one while the wheel is quick. */
export class Cast {
  readonly #sheets: Pick<Sheets, "has" | "put">;
  readonly all: Actor[] = [];
  /** The one that belongs to the group in the middle. */
  own: Actor | null = null;
  /** How far the wheel pushes those that stand, in pixels. */
  push = 0;
  /** What the one was doing that was taken out last. */
  #taken: Actor | null = null;

  constructor(sheets: Pick<Sheets, "has" | "put">) {
    this.#sheets = sheets;
  }

  enters(name: string, stand: Stand, part: Part, from = 0): Actor | null {
    if (!this.#sheets.has(name) || this.all.length >= MOST) return null;
    const actor: Actor = { name, stand, part, t: 0, x: 0, speed: 0, from, haste: 1, isShown: true, seen: 1, lift: 0, lifted: 0 };
    this.all.push(actor);
    return actor;
  }
  /** Whoever stands there goes, because another group is in the middle: into itself, or away with the wheel. */
  leaves(how: Partial<Pick<Actor, "speed" | "haste">> = {}): void {
    const { own } = this;
    if (!own) return;
    this.own = null;
    if (own.seen < LEAST) this.all.splice(this.all.indexOf(own), 1);
    else Object.assign(own, { from: 0, part: "go", t: 0 }, how);
  }
  /** There is no room for it now. What it does it goes on doing, so that it never begins anew while its group stays. */
  hides(lift = 0): void {
    if (this.own?.isShown) Object.assign(this.own, { isShown: false, lift });
  }
  /** It is seen again, and somewhere else if nobody saw it before. */
  shows(stand: Stand): void {
    const { own } = this;
    if (!own || own.isShown) return;
    if (own.seen < LEAST) Object.assign(own, { stand, lifted: 0 });
    Object.assign(own, { isShown: true, lift: 0 });
  }
  /** Whether it is there and nobody sees it. */
  get isHidden(): boolean {
    return this.own !== null && this.own.seen < LEAST;
  }
  /** The one that stands there is taken out as it is seen, by whoever goes on from it. */
  takes(): Picture | null {
    const { own } = this;
    if (!own) return null;
    this.all.splice(this.all.indexOf(own), 1);
    [this.own, this.#taken] = [null, own];
    return own.isShown ? this.#pictureOf(own) : null;
  }
  /** One stands there that was seen already, with that step of it. If it is the one that was taken out it goes on from there. */
  resumes(name: string, stand: Stand, step: number): void {
    const [own, last] = [this.enters(name, stand, "stay"), this.#taken];
    if (own && last?.name === name && this.#stepOf(last) === step) [own.part, own.t] = [last.part, last.t];
    this.own = own;
  }
  has(name: string): boolean {
    return this.#sheets.has(name);
  }
  clear(): void {
    this.all.length = 0;
    this.own = null;
  }

  /** `drift` is how far the edge moved to the right in this picture. */
  tick({ since, calm }: Sight, drift: number): void {
    this.push = clamp(this.push * Math.exp(-since / 170) + drift * 0.3, -46, 46);
    for (let k = this.all.length - 1; k >= 0; k -= 1) {
      const actor = this.all[k]!;
      if (!calm) this.#moves(actor, since);
      if (actor.part === "go" && this.#stepOf(actor) === null) {
        this.all.splice(k, 1);
        continue;
      }
      actor.seen = calm ? Number(actor.isShown) : actor.seen + ((actor.isShown ? 1 : 0) - actor.seen) * (1 - Math.exp(-since / (actor.isShown ? COMES : GOES)));
      if (actor.seen < LEAST) continue;
      const picture = this.#pictureOf(actor);
      picture.x += this.push * (actor === this.own ? 1 : 1.6);
      this.#sheets.put(picture);
    }
  }
  #moves(actor: Actor, since: number): void {
    actor.t += since * actor.haste;
    actor.x += (actor.speed * since) / 1000;
    actor.lifted = actor.isShown ? actor.lifted * Math.exp(-since / COMES) : actor.lifted + actor.lift * since;
    if (actor.part === "go") actor.speed *= Math.exp(-since / 200);
    if (actor.part === "come" && this.#stepOf(actor) === null) [actor.part, actor.t] = ["stay", 0];
    if (actor.from === 0) return;
    // It is pushed a little too far and comes back.
    const u = clamp(actor.t / PUSHES, 0, 1);
    if (actor.part !== "come" || u === 1) actor.x = actor.from = 0;
    else actor.x = -actor.from * (2.6 * (u - 1) ** 3 + 1.6 * (u - 1) ** 2);
  }
  /** Which step of its sheet it shows, or null after the last one of what ends. */
  #stepOf({ name, part, t }: Actor): number | null {
    const { parts, fps } = SHEETS[name]!;
    const [first, last] = parts[part];
    const [at, many] = [Math.floor((t * fps) / 1000), last - first + 1];
    if (at < many) return first + at;
    return part === "stay" ? first + (at % many) : null;
  }
  /** `x` is without the push. */
  #pictureOf(actor: Actor): Picture {
    const { name, stand, x, lifted, part, seen } = actor;
    return { name, step: this.#stepOf(actor) ?? SHEETS[name]!.parts[part][0], x: stand.x + x, y: footOf(name, stand) - lifted, cell: stand.cell, seen };
  }
}
/** How high its foot stands: each is as tall as it is, and none stands on a word or a cover. */
export function footOf(name: string, { y, cell, from, to }: Stand): number {
  const { h, y: foot } = SHEETS[name]!;
  return from === undefined || to === undefined ? y : Math.max(Math.min(y, to - (h - foot - LIGHT) * cell), from + (foot - LIGHT) * cell);
}
