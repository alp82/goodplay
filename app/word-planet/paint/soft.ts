import type { Glass, Pass } from "./glass.ts";
import type { Color } from "./looks.ts";
import { makeProgram, type Program } from "./programs.ts";
import { COLS, MOST, ROWS, SLOTS, SOFT_F, SOFT_V } from "./soft-shader.ts";

export interface SoftWorld {
  x: number;
  y: number;
  r: number;
  tint: Color;
  alpha: number;
  hover: number;
  /** Longer across and along the rising diagonal, and how far its covers lag behind, in pixels. */
  bend: readonly [q1: number, q2: number, lx: number, ly: number];
  /** Where it is drawn to and how strongly, and the tip that it stretches out, in pixels. */
  drawn: readonly [x: number, y: number, tipX: number, tipY: number];
  /** Which covers it has, or -1. How bright they are, how much of their color is left, and how little of it is in the night. */
  covers: readonly [grid: number, light: number, full: number, day: number];
}
/** The world that several share. */
export interface Core {
  x: number;
  y: number;
  r: number;
  bend: readonly [q1: number, q2: number, lx: number, ly: number];
  grid: number;
  alpha: number;
}
export interface Ripple {
  x: number;
  y: number;
  far: number;
  much: number;
  long: number;
}
export interface Cluster {
  worlds: SoftWorld[];
  /** How far two of them flow into each other, in pixels. */
  link: (a: number, b: number) => number;
  core: Core | null;
  ripples: Ripple[];
  alpha: number;
}
export interface GridLook {
  games: number[];
  /** Few of them stand together in the middle, in so many rows. */
  isFew: boolean;
  rows: number;
  /** How far it is rolled, in columns. */
  at: number;
  w: number;
  alpha: number;
  /** A game that is still a secret: its picture isn't even asked for. */
  isShut: (game: number) => boolean;
}
interface Slot {
  at: number;
  across: number;
  down: number;
  first: number;
  w: number;
  move: number;
}
/** Numbers for each cover: where its pictures are, how much of each is here, and its color. */
const EACH = 12;
const LINE = COLS * EACH;

/**
 * The painter of soft worlds: up to five whose outlines are one surface, with their covers bent along with it, and the world that they share coming out of the seam.
 *
 *   soft.begin()                                once in every picture
 *   const covers = soft.grid({ … })             the covers of one world. Gives its number
 *   soft.put({ worlds, link, core, … })         draws them where the painter is now
 */
export class SoftPainter implements Pass {
  readonly #glass: Glass;
  readonly #data = new Float32Array(LINE * ROWS * SLOTS);
  readonly #slots: Slot[] = Array.from({ length: SLOTS }, () => ({ at: 0, across: 1, down: 1, first: 0, w: 1, move: 0 }));
  readonly #list: Cluster[] = [];
  #used = 0;
  #next = 0;
  #isNew = false;
  #made: { program: Program; table: WebGLTexture; shape: WebGLVertexArrayObject } | null = null;
  readonly #lists = { ball: four(), tint: four(), warp: four(), how: four(), pull: four(), link: new Float32Array(MOST * MOST), grid: new Float32Array(SLOTS * 4), more: new Float32Array(SLOTS * 2), ripple: new Float32Array(8) };

  constructor(glass: Glass) {
    this.#glass = glass;
  }
  begin(): void {
    [this.#used, this.#next, this.#isNew, this.#list.length] = [0, 0, true, 0];
    // Its program takes a moment to make, so that happens before anybody needs it.
    if (this.#glass.frame === 2) this.put({ worlds: [{ x: -200, y: -200, r: 9, tint: [1, 1, 1], alpha: 1, hover: 0, bend: [0, 0, 0, 0], drawn: [0, 0, 0, 0], covers: [-1, 1, 1, 0] }], link: () => 0, core: null, ripples: [], alpha: 1 });
  }

  /** The covers of one world: the best one in the middle, and the others to both sides of it. */
  grid({ games, isFew, rows, at, w, alpha, isShut }: GridLook): number {
    const all = games.length;
    if (this.#used >= SLOTS || all === 0) return -1;
    const own = this.#used++;
    const wide = isFew && all <= 8 ? w * 1.22 : w;
    const gap = Math.max(2.5, wide * 0.075);
    const first = Math.round(at) - (COLS >> 1);
    this.#slots[own] = { at, across: wide + gap, down: wide / 0.75 + gap, first, w: wide, move: rows === 2 ? -0.5 : 0 };
    const start = own * ROWS * LINE;
    this.#data.fill(0, start, start + ROWS * LINE);
    for (let k = 2; k < COLS - 1; k += 1) for (let row = -3; row <= 3; row += 1) {
      const index = indexOf(first + k, row, { all, isFew, rows });
      if (index === null) continue;
      const [game, spot] = [games[index % all]!, start + (row + 3) * LINE + k * EACH];
      if (isShut(game)) [this.#data[spot], this.#data[spot + 4], this.#data[spot + 11]] = [game, -1, alpha];
      else this.#describe(game, wide, alpha, spot);
    }
    return own;
  }
  #describe(game: number, w: number, alpha: number, spot: number): void {
    const { covers, ratio } = this.#glass;
    if (alpha > 0.3) covers.want(game, w * ratio);
    covers.describe(game, w * ratio, alpha, this.#data, spot);
  }
  put(cluster: Cluster): void {
    const alpha = cluster.alpha * this.#glass.comes.seen;
    if (cluster.worlds.length === 0 || alpha < 0.004) return;
    this.#list.push({ ...cluster, alpha, worlds: cluster.worlds.slice(0, MOST) });
    this.#glass.add(this);
  }

  // --- The graphics side.
  #make(gl: WebGL2RenderingContext) {
    const table = gl.createTexture();
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, table);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, COLS * 3, ROWS * SLOTS);
    // All of it once. Firefox has to clear what was never filled, and says so.
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS * 3, ROWS * SLOTS, gl.RGBA, gl.FLOAT, this.#data);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
    return { program: makeProgram(gl, SOFT_V, SOFT_F), table, shape: gl.createVertexArray() };
  }
  draw(gl: WebGL2RenderingContext, { wide, tall, ratio, now }: Parameters<Pass["draw"]>[1]): void {
    const { program: { own, at }, table, shape } = (this.#made ??= this.#make(gl));
    const cluster = this.#list[this.#next++];
    if (!cluster) return;
    const box = boxOf(cluster, wide, tall);
    if (!box) return;
    gl.bindVertexArray(shape);
    gl.useProgram(own);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, table);
    if (this.#isNew && this.#used > 0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS * 3, ROWS * this.#used, gl.RGBA, gl.FLOAT, this.#data);
    this.#isNew = false;
    gl.uniform1i(at("table"), 4);
    const { covers } = this.#glass;
    for (const [k, name] of (["small", "middle", "sharp", "large"] as const).entries()) {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, covers[name].texture);
      gl.uniform1i(at(name), k);
    }
    gl.uniform2f(at("size"), wide, tall);
    gl.uniform4f(at("box"), ...box);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform1f(at("time"), (now / 1000) % 628.3);
    gl.uniform1f(at("whole"), cluster.alpha);
    this.#tell(gl, at, cluster);
    this.#tellCore(gl, at, cluster);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** Everything about the worlds of one cluster. */
  #tell(gl: WebGL2RenderingContext, at: Program["at"], { worlds, link }: Cluster): void {
    const lists = this.#lists;
    for (const [k, one] of worlds.entries()) {
      lists.ball.set([one.x, one.y, one.r, one.alpha], k * 4);
      lists.tint.set([...one.tint, one.hover], k * 4);
      lists.warp.set(one.bend, k * 4);
      lists.how.set(one.covers, k * 4);
      lists.pull.set(one.drawn, k * 4);
      for (let j = 0; j < k; j += 1) lists.link[k * MOST + j] = link(k, j);
    }
    for (const [k, { at: rolled, across, down, first, w, move }] of this.#slots.entries()) {
      lists.grid.set([rolled, across, down, first], k * 4);
      lists.more.set([w, move], k * 2);
    }
    gl.uniform1i(at("many"), worlds.length);
    for (const name of ["ball", "tint", "warp", "how", "pull", "grid"] as const) gl.uniform4fv(at(name), lists[name]);
    gl.uniform1fv(at("link"), lists.link);
    gl.uniform2fv(at("more"), lists.more);
  }
  /** About what they share, and the waves that go through it. */
  #tellCore(gl: WebGL2RenderingContext, at: Program["at"], { core, ripples }: Cluster): void {
    const { ripple } = this.#lists;
    ripple.fill(0);
    for (const [k, { x, y, far, much }] of ripples.slice(0, 2).entries()) ripple.set([x, y, far, much], k * 4);
    gl.uniform4fv(at("ripple"), ripple);
    gl.uniform2f(at("rippleLong"), ripples[0]?.long ?? 1, ripples[1]?.long ?? 1);
    const { x, y, r, bend, grid, alpha } = core ?? NO_CORE;
    gl.uniform4f(at("core"), x, y, r, 0);
    gl.uniform4fv(at("coreWarp"), bend);
    gl.uniform3f(at("coreHow"), grid, alpha, core ? 1 : 0);
  }
}
const NO_CORE: Core = { x: 0, y: 0, r: 0, bend: [0, 0, 0, 0], grid: -1, alpha: 0 };
const four = () => new Float32Array(MOST * 4);

/** Which game lies in this column and row, or null. Row 0 is the middle one, and two rows more go on above and below. */
function indexOf(col: number, row: number, { all, isFew, rows }: { all: number; isFew: boolean; rows: number }): number | null {
  const nth = col <= 0 ? -2 * col : 2 * col - 1;
  const line = row + (rows >> 1);
  if (line < 0 || line >= rows) return isFew || Math.abs(row) < 2 ? null : nth * 4 + ((row + 3) % 4) + Math.floor(all * 0.45);
  const index = nth * rows + (rows === 3 ? [1, 0, 2][line]! : line);
  return (isFew || all < 40) && index >= all ? null : index;
}

/** The part of the window that they can reach, or null when that is none. */
function boxOf({ worlds, core }: Cluster, wide: number, tall: number): [x: number, y: number, w: number, h: number] | null {
  let [left, right, top, low] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y, r } of core ? [...worlds, core] : worlds) {
    const reach = r * 1.62 + 30;
    [left, right, top, low] = [Math.min(left, x - reach), Math.max(right, x + reach), Math.min(top, y - reach), Math.max(low, y + reach)];
  }
  [left, right, top, low] = [Math.max(left, 0), Math.min(right, wide), Math.max(top, 0), Math.min(low, tall)];
  return right <= left || low <= top ? null : [(left + right) / 2, (top + low) / 2, (right - left) / 2, (low - top) / 2];
}
