import { colorOf } from "../draw-words.ts";
import { COLUMNS, OPEN, WALL, WHEELS } from "../groups.ts";
import { type Look, seat } from "../look.ts";
import type { Band, Color } from "../paint/looks.ts";
import { clamp, type Hit, type Play, smooth } from "../play.ts";
import type { Round } from "../round.ts";
import type { Word } from "../words.ts";
import { drawBall } from "./ball.ts";
import type { Orb } from "./moon.ts";
import type { Inside, Opening } from "./opened.ts";
import { COVER, coverOf } from "./shape.ts";

/** How much lower the planet stands on each level while there are moons above it, in parts of the window. */
const LOWER = [[0, 0], [COLUMNS, 0.255], [WHEELS, 0.105], [OPEN, 0], [WALL, 0]] as const;
/** Where the middle of a moon is that fills the window, in parts of it. */
const MIDDLE = 0.446;

/** The sky grows around a moon until its covers fill the window, and then they go to the arc on which the games of any word stand. */
export class InSky implements Opening {
  readonly #play: Play;
  readonly #round: Round;
  constructor(play: Play, round: Round) {
    [this.#play, this.#round] = [play, round];
  }
  look(own: Look, m: number): Look {
    const { crown, play: { tall } } = this.#round;
    const at = Math.max(1, LOWER.findIndex(([z]) => own.z <= z));
    const [[z1, a], [z2, b]] = [LOWER[at - 1]!, LOWER[at]!];
    const by = (a + (b - a) * smooth(z1, z2, own.z)) * crown * tall;
    const top = own.y - own.r + by;
    return { ...own, y: own.y + by + (tall * 1.16 - top) * smooth(0, 0.85, m * 0.6) };
  }
  /** How wide covers are when they fill the window. */
  get #cover(): number {
    const { s } = this.#round.look;
    return Math.min((this.#play.tall * 0.459 - 96 * s) / 1.5 / 1.408, 260 * s);
  }
  camera({ home, m, give }: Inside): (at: Orb) => Orb {
    const { wide, tall } = this.#play;
    const e = smooth(0, 1, m / 2);
    const by = ((7.5 * this.#cover) / home.r) ** e * (1 + 0.05 * give);
    const [x, y] = [home.x + (wide / 2 - home.x) * e, home.y + (tall * MIDDLE - home.y) * e];
    return (at) => ({ x: x + (at.x - home.x) * by, y: y + (at.y - home.y) * by, r: at.r * by });
  }
  /** Where all of its games stand in the end. */
  #arc(): { look: Look; tile: number } {
    return { look: this.#round.at(WALL), tile: this.#round.wallTile };
  }

  draw(inside: Inside): void {
    const { list, wall, home, m, give, now } = inside;
    const { glass, calm, secrets } = this.#play;
    const up = Math.min(...list.map((moon) => moon.up));
    const ball = list.length > 1 ? this.camera(inside)(home) : list[0]!.seen;
    const last = this.#cover;
    const first = (list.length > 1 ? coverOf(wall, home.r) : home.r * COVER) * Math.max(0.05, up) ** 0.5;
    const w = first * (last / first) ** smooth(0, 1, m / 2) * (1 + 0.05 * give);
    const tint = mixed(list.map(({ word }) => colorOf(word.area)));
    const [round, alpha] = [1 - smooth(1.05, 1.9, m), smooth(0.02, 0.3, up)];
    const sway = calm ? 0 : Math.sin(now / 9000) * 0.55 * (1 - smooth(0, 1, m)) * round;
    glass.moon({ ...ball, tint, alpha: alpha * smooth(0, 0.25, up), front: false });
    drawBall(this.#play, wall, ball, { now, w, round, alpha, foot: 1 - smooth(1.4, 1.9, m), sway, secret: secrets.of(list.map(({ word }) => word)), arc: { ...this.#arc(), e: smooth(0.75, 1.9, m) } });
    if (round > 0.01) glass.moon({ ...ball, tint, alpha: alpha * round * smooth(0, 0.25, up), front: true });
  }

  /** The ground comes up as before the wall of any word, with the words large in it. */
  drawWords({ list, m }: Inside): void {
    const { play: { wide, tall, glass }, n } = this.#round;
    const { look } = this.#arc();
    const { s, r } = look;
    const top = look.y - r;
    const { x, y } = seat({ x: wide / 2, y: top + (tall * 1.1 - top) * (1 - smooth(0.7, 1.7, m)) }, r);
    const [late, deep] = [smooth(1.15, 1.85, m), look.lands[0] - 4];
    const { tint } = glass;
    // On the way the light at the edge goes over from the planet to it.
    if (m > 0.6) glass.ground = [x, y, r, Math.abs(1 - 2 * smooth(0.2, 1, m)) * (1 - 0.35 * clamp(m - 1, 0, 1))];
    const step = ((look.long / n) * ((r - deep / 2) / r)) / 20;
    const bands: Band[] = late > 0 ? [{ from: 2, to: deep, alpha: late, phase: 0, step, mark: 9 * s, color: tint, hover: 0 }] : [];
    glass.world({ x, y, r, tint, alpha: 1, reach: s, bands, pointer: this.#play.pointer, soil: 0 });
    this.#title(list.map(({ word }) => word), { x, y, r: r - look.word.deep - 6 * s, size: 50 * s, alpha: smooth(0.35, 0.9, m) });
  }
  /** How far the words reach to each side of the middle, so that the die finds a place beside them. */
  half = 0;
  /** Side by side on the edge, as large as they fit. */
  #title(words: Word[], { x, y, r, size, alpha }: Orb & { size: number; alpha: number }): void {
    const { glass, wide } = this.#play;
    const gap = size * 0.62;
    const long = words.reduce((sum, { text }) => sum + glass.measure(text, size), 0) + gap * (words.length - 1);
    const by = Math.min(1, (wide * 0.8) / long);
    this.half = (long * by) / 2;
    let at = -this.half;
    for (const { text, area } of words) {
      const w = glass.measure(text, size * by);
      const turn = (at + w / 2) / r;
      glass.say(text, x + Math.sin(turn) * r, y - Math.cos(turn) * r, size * by, { turn, bend: 1 / r, alpha, halo: 0, color: colorOf(area) });
      at += w + gap * by;
    }
  }
  coverAt(row: number): Hit | null {
    const { look: { x, y, r, s }, tile } = this.#arc();
    const top = y - r;
    return this.#play.hit({ x, y: top - 4 * s - (2.5 - clamp(row, 0, 2)) * tile * 1.4083 }) ?? this.#play.hit({ x, y: top - tile * 0.7 });
  }
}
const mixed = (colors: Color[]): Color => {
  const mean = (k: 0 | 1 | 2) => colors.reduce((sum, color) => sum + color[k], 0) / colors.length;
  return [mean(0), mean(1), mean(2)];
};
