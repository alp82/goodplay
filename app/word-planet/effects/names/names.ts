import { PLACES, LOOK, type Place } from "../../groups.ts";
import type { Label, Sight } from "../../moments.ts";
import type { Pass } from "../../paint/glass.ts";
import { type Program, programSoon } from "../../paint/programs.ts";
import { smooth } from "../../play.ts";
import { INKS } from "../colors.ts";
import { DETAILS } from "./details.ts";
import { OUTLINES } from "./outlines.ts";
import { Paper } from "./paper.ts";
import { type Shape, shapeOf } from "./shape.ts";
import { LONG } from "./tools.ts";

/** The name of an area, with what lies around it. */
interface One {
  area: Place;
  paper: Paper | null;
  texture: WebGLTexture | null;
  isNew: boolean;
  /** Where it stands around the planet, how large, and how much of it is there. */
  turn: number;
  r: number;
  size: number;
  isBelow: boolean;
  alpha: number;
  /** How much of its line has come since it was made. */
  come: number;
  /** How often it did something. */
  n: number;
}
/** How long all of them rest between two, and before the first one, in seconds. */
const [PAUSE, FIRST] = [1.5, 1.2];
/** Its pictures a second, as somebody would draw them. */
const FPS = 30;
/** While the planet turns faster than this nobody begins anything, in radians a second. */
const FAST = 0.9;
/** The names go when one comes nearer, and what lies around them goes first. */
const [LEAVES, GONE] = [0.3, 0.6];
/** So many milliseconds of each picture go into making them, so that nobody waits for one. */
const WORK = 2.5;
/** So many others do something before it is the same one's turn again. */
const OTHERS = 4;
/** So many parts bend along the planet. */
const PARTS = 24;

const V = `#version 300 es
precision highp float; uniform vec2 screen; uniform vec4 spot; uniform vec4 how; uniform vec4 paper; out vec2 at; out float high;
void main() {
  vec2 u = vec2(float(gl_VertexID >> 1) / ${PARTS}., float(gl_VertexID & 1)); at = u * paper.xy;
  float along = (at.x - paper.z) * how.x * how.y, up = (paper.w - at.y) * how.x * how.y, a = spot.w + along / spot.z; high = spot.z + up;
  vec2 q = spot.xy + vec2(sin(a), -cos(a)) * high; gl_Position = vec4(q.x / screen.x * 2. - 1., 1. - q.y / screen.y * 2., 0., 1.);
}`;
/** Every pixel is as sharp as the screen can show it, however it is turned. */
const F = `#version 300 es
precision highp float; in vec2 at; in float high; uniform sampler2D sheet; uniform vec4 paper; uniform vec4 how; uniform float ratio; out vec4 color;
void main() {
  vec2 seam = floor(at + .5), wide = max(fwidth(at), vec2(.0001)); vec2 p = seam + clamp((at - seam) / wide, -.5, .5);
  color = texture(sheet, p / paper.xy) * how.z * clamp((high - how.w) * ratio + .5, 0., 1.);
}`;

/**
 * The names of the areas, while one sees the whole planet: each has a line of pixels around it, and now and then a small thing happens to one of them.
 * Only one of them does something at a time, for about as long as it takes to look there. Then all of them rest.
 */
export class Names implements Pass {
  readonly #all: One[] = PLACES.map((area) => ({ area, paper: null, texture: null, isNew: false, turn: 0, r: 1, size: 0, isBelow: false, alpha: 0, come: 0, n: 0 }));
  #setting = "";
  /** The one that is being made. */
  #work: { one: One; steps: Generator<void, Shape> } | null = null;
  #rest = 1;
  #cell = 1;
  /** Seconds. */
  #now = 0;
  /** Who does something, since when, and which picture of it was drawn last. */
  #own: One | null = null;
  #from = 0;
  #picture = -1;
  #next = FIRST;
  #near: Place | null = null;
  readonly #last: One[] = [];
  #ground = { x: 0, y: 0, r: 0 };
  readonly #gone: WebGLTexture[] = [];
  #made: { program: () => Program | null; shape: WebGLVertexArrayObject } | null = null;

  tick(sight: Sight): void {
    const { z, since, ground, calm, glass, area } = sight;
    if (z > GONE) return;
    this.#now += Math.min(0.1, since / 1000);
    this.#ground = ground;
    for (const one of this.#all) one.alpha = 0;
    for (const label of sight.labels) if (label.what === "area") this.#stands(label, sight);
    this.#makes(sight);
    if (!calm) {
      if (area && area !== this.#near) this.#answers(area);
      this.#near = area;
      this.#acts(sight);
    }
    glass.under("names", this);
  }
  #of(area: Place): One {
    return this.#all[PLACES.indexOf(area)]!;
  }
  #stands({ area, x, y, size, turn, seen }: Label, { ground, z, since, calm }: Sight): void {
    const one = this.#of(area);
    one.turn = Math.atan2(x - ground.x, ground.y - y);
    one.r = Math.hypot(x - ground.x, y - ground.y);
    [one.size, one.isBelow, one.alpha] = [size, Math.cos(turn - one.turn) < 0, seen * (1 - smooth(0, LEAVES, z))];
    one.come = one.paper ? Math.min(1, one.come + (calm ? 1 : since / 250)) : 0;
  }
  /** One after the other, a little in each picture. */
  #makes({ z, glass }: Sight): void {
    const seen = this.#all.find(({ alpha }) => alpha > 0);
    if (z > 0.01 || !seen) return;
    const { size } = seen;
    const cell = Math.max(glass.ratio > 1.4 ? 2 : 1.5, Math.round(size * 0.05 * glass.ratio)) / glass.ratio;
    const setting = `${size.toFixed(1)}/${cell}`;
    if (setting !== this.#setting) {
      this.#stops();
      [this.#setting, this.#cell, this.#rest] = [setting, cell, size];
      this.#work = null;
      for (const one of this.#all) one.paper = null;
    }
    const next = this.#all.find(({ paper }) => !paper);
    if (!next) return;
    const { one, steps } = (this.#work ??= { one: next, steps: shapeOf(glass.letters, glass.ink, { text: LOOK[next.area].name, size, cell }) });
    const until = performance.now() + WORK;
    let step = steps.next();
    while (!step.done && performance.now() < until) step = steps.next();
    if (!step.done) return;
    this.#work = null;
    one.paper = new Paper(step.value, INKS[one.area]);
    this.#shows(one, -1);
    if (one.texture) this.#gone.push(one.texture);
    [one.texture, one.come] = [null, 0];
  }
  #shows(one: One, t: number): void {
    const { paper, area, n } = one;
    if (!paper) return;
    paper.clear();
    OUTLINES[area](paper, t, n);
    if (t >= 0) DETAILS[area](paper, t, n);
    one.isNew = true;
  }

  #starts(one: One): void {
    this.#stops();
    [this.#own, this.#from, this.#picture] = [one, this.#now, -1];
    this.#last.push(one);
    if (this.#last.length > OTHERS) this.#last.shift();
  }
  #stops(): void {
    const one = this.#own;
    if (!one) return;
    this.#shows(one, -1);
    one.n += 1;
    [this.#own, this.#next] = [null, this.#now + PAUSE];
  }
  /** Whoever is meant answers at once. */
  #answers(area: Place): void {
    const one = this.#of(area);
    if (one !== this.#own && one.alpha > 0.5) this.#starts(one);
  }
  #acts({ z, to, speed, pitch, ground }: Sight): void {
    const own = this.#own;
    if (own) {
      const t = this.#now - this.#from;
      const picture = Math.floor(t * FPS);
      if (t >= LONG || own.alpha < 0.05) this.#stops();
      else if (picture !== this.#picture) {
        this.#picture = picture;
        this.#shows(own, t);
      }
      return;
    }
    if (z > 0.01 || to > 0 || Math.abs(speed * pitch) / ground.r > FAST) this.#next = Math.max(this.#next, this.#now + 0.5);
    if (this.#now < this.#next) return;
    // Whoever didn't do anything for a while, and one that somebody sees.
    const free = this.#all.filter((one) => one.alpha > 0.8 && one.paper && !this.#last.includes(one));
    if (free.length > 0) this.#starts(free[Math.floor(Math.random() * free.length)]!);
  }

  draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1]): void {
    const { program, shape } = (this.#made ??= { program: programSoon(gl, V, F), shape: gl.createVertexArray() });
    const built = program();
    if (!built) return;
    const { own, at } = built;
    while (this.#gone.length > 0) gl.deleteTexture(this.#gone.pop()!);
    gl.bindVertexArray(shape);
    gl.useProgram(own);
    gl.uniform2f(at("screen"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform1i(at("sheet"), 0);
    gl.activeTexture(gl.TEXTURE0);
    const { x, y, r } = this.#ground;
    for (const one of this.#all) {
      const { paper } = one;
      if (!paper || (one.alpha < 0.01 && one.texture)) continue;
      this.#brings(gl, one, paper);
      gl.uniform4f(at("spot"), x, y, one.r, one.turn);
      gl.uniform4f(at("how"), this.#cell * (one.isBelow ? -1 : 1), one.size / this.#rest, one.alpha * one.come, r + 1);
      gl.uniform4f(at("paper"), paper.w, paper.h, paper.shape.x, paper.shape.y);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (PARTS + 1) * 2);
    }
  }
  #brings(gl: WebGL2RenderingContext, one: One, { w, h, data }: Paper): void {
    const isFirst = !one.texture;
    one.texture ??= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, one.texture);
    if (isFirst) {
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
      for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    }
    if (!one.isNew) return;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    one.isNew = false;
  }
}
