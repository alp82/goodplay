import { colorOf } from "../draw-words.ts";
import type { Core, Ripple, SoftWorld } from "../paint/soft.ts";
import { SoftPainter } from "../paint/soft.ts";
import { clamp, type Play, smooth } from "../play.ts";
import type { Body, Group } from "./body.ts";
import type { Moon, Orb } from "./moon.ts";
import type { Moons } from "./moons.ts";
import { COVER, coreOf, coverOf } from "./shape.ts";

/** How everybody is seen in this picture. */
export interface Seeing {
  now: number;
  /** Where something of the sky is seen while one goes nearer to a part of it. */
  place: (at: Orb) => Orb;
  /** Those that somebody else draws, because one goes into them, and how much of all others is there. */
  opened: Moon[];
  fade: number;
  /** How far all covers are rolled, in columns: they never lie quite still. */
  sway: number;
}

/** Everybody whose skin may touch, with what they share. They are drawn together. */
interface Family {
  list: Moon[];
  bodies: (Body<Moon> | null)[];
  group: Group<Moon> | null;
  /** How much larger one sees them than they are. */
  by: number;
  alpha: number;
}

/** How moons look: soft worlds of covers that flow into each other. */
export class Worlds {
  readonly #play: Play;
  readonly #moons: Moons;
  readonly #soft: SoftPainter;
  constructor(play: Play, moons: Moons) {
    [this.#play, this.#moons, this.#soft] = [play, moons, new SoftPainter(play.glass)];
  }

  draw(seeing: Seeing): void {
    const { list: moons, merge } = this.#moons;
    this.#soft.begin();
    const done = new Set<Moon>();
    for (const moon of moons) {
      if (done.has(moon) || moon.up <= 0.02) continue;
      const list = this.#around(moon);
      for (const one of list) done.add(one);
      const isOpened = list.some((one) => seeing.opened.includes(one));
      if (isOpened && list.length === 1) continue;
      const bodies = list.map((one) => merge.body(one));
      const group = bodies.find((body) => body?.group)?.group ?? null;
      const first = list[0]!;
      this.#family({ list, bodies, group, by: first.seen.r / Math.max(1, first.r), alpha: seeing.opened.length > 0 ? seeing.fade : 1 }, seeing);
    }
  }
  #around(moon: Moon): Moon[] {
    const { merge } = this.#moons;
    const body = merge.body(moon);
    if (!body) return [moon];
    const list = [body];
    for (let k = 0; k < list.length; k += 1) for (const { a, b, k: flows } of merge.pairs) {
      const other = a === list[k] ? b : b === list[k] ? a : null;
      if (other && !list.includes(other) && (flows > 0.5 || (other.group && other.group === list[k]!.group))) list.push(other);
    }
    return list.map(({ own }) => own);
  }

  #family(family: Family, { now, place, sway }: Seeing): void {
    const { wide, deep, glass } = this.#play;
    const { list, bodies, group, by, alpha } = family;
    if (alpha < 0.004 || list.every(({ seen: { x, y, r } }) => x + r * 2 < 0 || x - r * 2 > wide || y + r * 2 < 0 || y - r * 2 > deep)) return;
    const { merge } = this.#moons;
    const worlds = list.map((moon, k) => this.#world(moon, bodies[k] ?? null, family, { now, sway }));
    const core = group && group.e > 0.004 ? this.#core(group, by, { now, place, sway }) : null;
    const ripples = merge.waves.filter(({ x, y }) => group && Math.hypot(x - group.x, y - group.y) < 5 * list[0]!.r).map(({ x, y, age, much, r }): Ripple => {
      const at = place({ x, y, r });
      return { x: at.x, y: at.y, far: age * 4.6 * at.r, much: 0.5 * much * Math.exp(-2.9 * age) * smooth(0, 0.05, age), long: at.r * 0.24 };
    });
    this.#soft.put({
      worlds, core, ripples, alpha,
      link: (a, b) => {
        const [one, two] = [bodies[a], bodies[b]];
        return one && two ? (merge.between(one, two)?.k ?? 0) * by : 0;
      },
    });
    // What is left where a thread tore.
    for (const { x, y, age, r, turn } of merge.torn) {
      const [at, go, off] = [place({ x, y, r }), Math.exp(-7 * age), smooth(0, 0.3, age)];
      if (go > 0.02) for (const way of [-1, 1]) glass.shape(at.x + Math.cos(turn) * way * off * at.r * 0.5, at.y + Math.sin(turn) * way * off * at.r * 0.5, at.r * (0.42 - 0.2 * off), at.r * 0.1 * go, { turn, alpha: 0.8 * go * alpha, color: [1, 0.96, 1], round: 99, soft: at.r * 0.09 });
    }
  }

  #world(moon: Moon, body: Body<Moon> | null, { group, by }: Family, { now, sway }: Pick<Seeing, "now" | "sway">): SoftWorld {
    const { seen: { x, y, r }, word, up, light } = moon;
    const s = this.#moons.round.look.s;
    const isIn = group !== null && body?.group === group;
    const e = isIn ? clamp(group.e, 0, 1) : 0;
    const wall = this.#moons.wall([moon]);
    const grid = this.#soft.grid({ games: wall.games, isFew: wall.isFew, rows: wall.rows, at: wall.wheel.at + sway, w: Math.min(moon.r * COVER * by ** (by < 1 ? 1 : 0.6), 168 * s), alpha: wall.shown(now) * smooth(0.02, 0.3, up), isShut: this.#play.secrets.shutter([word]) });
    // One that is meant leans out a little, and what they share is louder than what each has alone.
    const [lean, quiet] = [isIn ? light * 0.6 : 0, e * (1 - 0.7 * light)];
    const turn = isIn && body ? body.slot + group.turn : 0;
    const { q1 = 0, q2 = 0, lx = 0, ly = 0, px = 0, py = 0, tx = 0, ty = 0 } = body ?? {};
    const tip = Math.max(0, body?.tip ?? 0) * by;
    return {
      x, y, r, tint: colorOf(word.area), alpha: smooth(0, 0.25, up), hover: light, bend: [q1, q2, lx * by, ly * by],
      drawn: [px + Math.cos(turn) * lean, py + Math.sin(turn) * lean, tx * tip, ty * tip], covers: [grid, 1 - 0.3 * quiet, 1 - 0.3 * quiet, 0.6 * e],
    };
  }
  /** The world that several share. */
  #core(group: Group<Moon>, by: number, { now, place, sway }: Pick<Seeing, "now" | "place" | "sway">): Core {
    const list = group.list.map(({ own }) => own);
    const wall = this.#moons.wall(list);
    const { games, isFew, rows } = wall;
    const full = coreOf(group);
    // An even number of columns has its middle between two of them.
    const half = isFew && Math.ceil(games.length / rows) % 2 === 0 ? 0.5 : 0;
    const grid = this.#soft.grid({ games, isFew, rows, at: wall.wheel.at + sway * 0.5 + half, w: coverOf(wall, full) * by * clamp(group.e, 0.3, 1.2), alpha: wall.shown(now), isShut: this.#play.secrets.shutter(list.map(({ word }) => word)) });
    return { ...place({ x: group.x, y: group.y, r: full * group.e }), bend: [group.q1, group.q2, group.lx * by, group.ly * by], grid, alpha: smooth(0.03, 0.25, group.e), flare: group.flare * 0.8 };
  }
}
