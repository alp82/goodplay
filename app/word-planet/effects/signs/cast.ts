import { clamp } from "../../play.ts";
import type { Sight } from "../../moments.ts";
import { type Part, SHEETS, type Sheets } from "./sheets.ts";

/** Where a sign stands, and how large its pixels are. `from` and `to` are the page's head above it and the covers below it. */
export interface Stand {
  x: number;
  y: number;
  cell: number;
  from?: number;
  to?: number;
}
/** A sign that is seen now, and what it does. */
interface Actor {
  name: string;
  stand: Stand;
  part: Part;
  /** For how long it does that, in milliseconds. */
  t: number;
  /** How far it is from its place, in pixels, and how fast it goes. */
  x: number;
  speed: number;
  /** It rushes past, or comes in like that and brakes at its place. */
  way: "stands" | "rushes" | "brakes";
  /** From how far the wheel pushes it in. */
  from: number;
  /** How much quicker it goes than usual, and how fast it is lifted meanwhile, in pixels a millisecond. */
  haste: number;
  lift: number;
}
/** More than so many are never seen at once. */
const MOST = 8;
/** How wide a sign is with its light, in its own pixels, and how wide that light is, which may lie over an edge. */
export const [WIDE, LIGHT] = [74, 3];
/** How long the wheel pushes one in, in milliseconds. */
const PUSHES = 430;
/** The spring that brakes one that rushes in, and how it is damped. */
const [PULLS, DAMPS] = [56, 10.4];

/** The signs that are seen: how each of them comes, stays, goes, rushes past and brakes. Who has to is up to `sky-sign.ts` and `side-sign.ts`. */
export class Cast {
  readonly #sheets: Pick<Sheets, "has" | "put">;
  readonly all: Actor[] = [];
  /** The one that belongs to the group in the middle. */
  own: Actor | null = null;
  /** How far the wheel pushes those that stand, in pixels. */
  #push = 0;

  constructor(sheets: Pick<Sheets, "has" | "put">) {
    this.#sheets = sheets;
  }

  enters(name: string, stand: Stand, part: Part, { x = 0, speed = 0, from = 0, way = "stands" }: Partial<Pick<Actor, "x" | "speed" | "from" | "way">> = {}): Actor | null {
    if (!this.#sheets.has(name) || this.all.length >= MOST) return null;
    const actor: Actor = { name, stand, part, t: 0, x, speed, way, from, haste: 1, lift: 0 };
    this.all.push(actor);
    return actor;
  }
  /** Whoever stands there goes: into itself, or away with the wheel. */
  leaves(how: Partial<Pick<Actor, "speed" | "way" | "haste" | "lift">> = {}): void {
    const { own } = this;
    if (!own) return;
    Object.assign(own, { way: "stands", from: 0, part: how.way === "rushes" ? "fast" : "go", t: 0 }, how);
    this.own = null;
  }
  clear(): void {
    this.all.length = 0;
    this.own = null;
  }

  /** `drift` is how far the edge moved to the right in this picture. */
  tick({ since, wide, calm, ground }: Sight, drift: number): void {
    this.#push = clamp(this.#push * Math.exp(-since / 170) + drift * 0.3, -46, 46);
    for (let k = this.all.length - 1; k >= 0; k -= 1) {
      const actor = this.all[k]!;
      if (!calm) this.#moves(actor, since, wide);
      if (this.#isOver(actor, wide)) this.all.splice(k, 1);
      else this.#shows(actor, ground.r);
    }
  }
  #moves(actor: Actor, since: number, wide: number): void {
    actor.t += since * actor.haste;
    if (actor.way === "brakes") this.#brakes(actor, since / 1000, wide);
    else actor.x += (actor.speed * since) / 1000;
    if (actor.part === "go") actor.speed *= Math.exp(-since / 200);
    if (actor.part === "come" && this.#stepOf(actor) === null) [actor.part, actor.t] = ["stay", 0];
    if (actor.from === 0) return;
    // It is pushed a little too far and comes back.
    const u = clamp(actor.t / PUSHES, 0, 1);
    if (actor.part !== "come" || u === 1) actor.x = actor.from = 0;
    else actor.x = -actor.from * (2.6 * (u - 1) ** 3 + 1.6 * (u - 1) ** 2);
  }
  /** It comes in at full speed, goes too far, and is pulled back. */
  #brakes(actor: Actor, seconds: number, wide: number): void {
    const step = seconds / 4;
    for (let k = 0; k < 4; k += 1) {
      actor.speed += (-PULLS * actor.x - DAMPS * actor.speed) * step;
      actor.x += actor.speed * step;
    }
    if (actor.part === "fast" && Math.abs(actor.speed) < wide * 0.35) [actor.part, actor.t] = ["stay", 0];
    if (Math.abs(actor.x) < 0.6 && Math.abs(actor.speed) < 8) [actor.way, actor.speed, actor.x] = ["stands", 0, 0];
  }
  /** Which step of its sheet it shows, or null after the last one of what ends. */
  #stepOf({ name, part, t }: Actor): number | null {
    const { parts, fps } = SHEETS[name]!;
    const [first, last] = parts[part];
    const [at, many] = [Math.floor((t * fps) / 1000), last - first + 1];
    if (at < many) return first + at;
    return part === "stay" || part === "fast" ? first + (at % many) : null;
  }
  #isOver(actor: Actor, wide: number): boolean {
    if (actor.part === "go") return this.#stepOf(actor) === null;
    return actor.way === "rushes" && Math.abs(actor.x) > wide * 0.5 + WIDE * actor.stand.cell;
  }
  #shows(actor: Actor, r: number): void {
    const { name, stand, x: away, way, lift, t, part, speed } = actor;
    const { h, y: foot } = SHEETS[name]!;
    const x = away + (way === "stands" ? this.#push * (actor === this.own ? 1 : 1.6) : 0);
    let { y } = stand;
    // Each is as tall as it is, and none stands on a word or a cover.
    if (stand.from !== undefined && stand.to !== undefined) y = Math.max(Math.min(y, stand.to - (h - foot - LIGHT) * stand.cell), stand.from + (foot - LIGHT) * stand.cell);
    // What rushes past goes along the planet.
    y += way === "stands" ? -lift * t : (x * x) / (4 * r);
    this.#sheets.put({ name, step: this.#stepOf(actor) ?? SHEETS[name]!.parts[part][0], x: stand.x + x, y, cell: stand.cell, isFlipped: part === "fast" && speed > 0 });
  }
}
