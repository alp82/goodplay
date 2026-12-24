import { broken } from "../draw-side-words.ts";
import { colorOf } from "../draw-words.ts";
import { clamp, type Play, type Point, smooth } from "../play.ts";
import type { Group } from "./body.ts";
import type { Moon } from "./moon.ts";
import type { Moons } from "./moons.ts";
import { reachOf } from "./shape.ts";

/** Where a name stands, for whoever presses it. */
export interface Plate extends Point {
  moon: Moon;
  w: number;
  h: number;
}
/** How large names are at most, and on a phone, and how far one line is from the next there. */
const [SIZE, SIZE_PHONE, DOWN] = [32, 14, 16];
/** How far something lies from the top, to the left with less than 0. */
const fromTop = (turn: number): number => Math.atan2(Math.cos(turn), -Math.sin(turn));

export function fitted({ glass }: Play, text: string, room: number, most: number): number {
  const wide = glass.measure(text, most);
  if (wide <= room) return most;
  // Smaller letters are narrower, so the second look is the right one.
  const size = (most * room) / wide;
  return Math.min(most, (size * room) / glass.measure(text, size));
}

/** On a phone: the lines of the name of a moon that stands for itself, and how wide they are where all have the same room. */
export function standing(play: Play, { here, merge, round: { look: { s } } }: Moons, text: string): { lines: string[]; room: number; w: number } {
  const alone = here.filter((moon) => moon.with.size === 0).length + merge.groups.length * 2;
  const room = play.wide / Math.max(1, alone) - 16;
  const lines = broken(play, text, SIZE_PHONE * s, room);
  return { lines, room, w: Math.min(room, Math.max(...lines.map((line) => play.glass.measure(line, SIZE_PHONE * s)))) };
}

/** The names of the moons. Each stands on its own moon, on the outside of those that are one. On a phone they stand straight. */
export class Names {
  readonly #play: Play;
  readonly #moons: Moons;
  /** How far around its moon a name has gone. It follows softly. */
  readonly #lean = new Map<Moon, number>();
  plates: Plate[] = [];
  constructor(play: Play, moons: Moons) {
    [this.#play, this.#moons] = [play, moons];
  }
  draw(since: number, told: number): void {
    this.plates = [];
    if (told <= 0.01) return;
    if (this.#play.isPhone) this.#straight(told);
    else this.#bent(since, told);
  }
  at({ x, y }: Point): Moon | null {
    return this.plates.find((box) => Math.abs(x - box.x) < box.w / 2 + 8 && Math.abs(y - box.y) < box.h * 0.62 + 8)?.moon ?? null;
  }

  #bent(since: number, told: number): void {
    const { list, merge, round: { look: { s } } } = this.#moons;
    const slow = 1 - Math.exp(-since / 42);
    for (const moon of this.#lean.keys()) if (!list.includes(moon)) this.#lean.delete(moon);
    for (const moon of list) {
      const { word, seen: { x, y, r }, up, light } = moon;
      const size = fitted(this.#play, word.text, r * 2.05, SIZE * s) * smooth(0.2, 0.9, up);
      if (up <= 0.02 || size < 5) continue;
      const body = merge.body(moon);
      const group = body?.group;
      const wants = body && group ? clamp(fromTop(body.slot + group.turn) * 0.42, -1.15, 1.15) * (1 - clamp(group.strain, 0, 1)) : 0;
      const before = this.#lean.get(moon) ?? 0;
      const turn = before + (wants - before) * slow;
      this.#lean.set(moon, turn);
      // A squeezed one is higher or lower there.
      const high = r * (1 - (body?.q1 ?? 0) * Math.cos(2 * turn) - (body?.q2 ?? 0) * Math.sin(2 * turn)) + size * 0.62 + 5 * s;
      const at = { x: x + Math.sin(turn) * high, y: y - Math.cos(turn) * high };
      this.#play.glass.say(word.text, at.x, at.y, size * (1 + 0.05 * light), { turn, bend: 1 / high, color: colorOf(word.area), alpha: told, halo: 0.9 });
      const w = this.#play.glass.measure(word.text, size);
      const aside = Math.abs(Math.sin(turn));
      if (told > 0.5 && !moon.isGoing) this.plates.push({ moon, ...at, w: w * Math.max(0.4, Math.cos(turn)) + size * aside, h: size + w * 0.8 * aside });
    }
  }

  // --- On a phone that of a single one stands above it, and those of several beside what they share.
  #straight(told: number): void {
    const { list, merge, round: { look: { s } } } = this.#moons;
    const { wide } = this.#play;
    for (const moon of list) {
      if (moon.up <= 0.02 || moon.with.size > 0) continue;
      const { lines, room, w } = standing(this.#play, this.#moons, moon.word.text);
      const half = w / 2 + 8;
      const { x, y, r } = moon.seen;
      this.#say(moon, lines, { x: clamp(x, half, wide - half), y: y - r - 11 * s - (lines.length - 1) * DOWN * s, align: "center", room, told });
    }
    for (const group of merge.groups) this.#beside(group, told);
  }
  #beside(group: Group<Moon>, told: number): void {
    const { merge, round: { look: { s } } } = this.#moons;
    const isRight = group.x < this.#play.wide / 2;
    const x = group.x + (isRight ? 1 : -1) * (reachOf(merge, group).x + 9 * s);
    const room = 120 * s;
    const all = group.list.toSorted((a, b) => a.x - b.x).map(({ own }) => ({ own, lines: broken(this.#play, own.word.text, SIZE_PHONE * s, room) }));
    const many = all.reduce((sum, { lines }) => sum + lines.length, 0);
    let y = group.y - ((many - 1) * DOWN * s) / 2 - ((all.length - 1) * 3 * s) / 2;
    for (const { own, lines } of all) {
      this.#say(own, lines, { x, y, align: isRight ? "left" : "right", room, told });
      y += (lines.length * DOWN + 3) * s;
    }
  }
  #say(moon: Moon, lines: string[], { x, y, align, room, told }: Point & { align: "left" | "center" | "right"; room: number; told: number }): void {
    const { glass } = this.#play;
    const { s } = this.#moons.round.look;
    const down = DOWN * s;
    let w = 0;
    for (const [k, line] of lines.entries()) {
      const size = fitted(this.#play, line, room, SIZE_PHONE * s);
      w = Math.max(w, glass.measure(line, size));
      glass.say(line, x, y + k * down, size, { align, color: colorOf(moon.word.area), alpha: told * smooth(0.3, 1, moon.up), halo: 0.9 });
    }
    if (told > 0.5 && !moon.isGoing) this.plates.push({ moon, x: align === "center" ? x : align === "left" ? x + w / 2 : x - w / 2, y: y + ((lines.length - 1) * down) / 2, w, h: lines.length * down });
  }
}
