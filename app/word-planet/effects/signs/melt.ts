import type { Pass } from "../../paint/glass.ts";
import { type Program, programSoon } from "../../paint/programs.ts";
import { INKS } from "../colors.ts";
import { ROWS } from "./outline.ts";
import { SHEETS, type Sheets } from "./sheets.ts";

/** A sign on its way from one picture into another one: how far, over how many of its pixels it is blurred, which way it leans (from -1 to 1), how much of it is there, and where its foot stands. */
export interface Melted {
  from: { name: string; step: number };
  to: { name: string; step: number };
  t: number;
  blur: number;
  lean: number;
  seen: number;
  x: number;
  y: number;
  cell: number;
}
/** So many pixels lie around it for its blur. */
const ROUND = 20;

const V = `#version 300 es
uniform vec2 screen; uniform vec4 box; uniform vec3 foot; out vec2 at;
void main() {
  at = box.xy + vec2(gl_VertexID & 1, gl_VertexID >> 1) * box.zw;
  vec2 q = foot.xy + at * foot.z; gl_Position = vec4(q.x / screen.x * 2. - 1., 1. - q.y / screen.y * 2., 0., 1.);
}`;
/**
 * Each row of pixels slides from where it lies in the one sign to where it lies in the other one, and gets as long as it is there. So there is one shape all the time, and never two.
 * Its colors go over in runs along the same way, and then all of it is blurred along it, with a longer tail behind it.
 */
const F = `#version 300 es
precision highp float; in vec2 at; out vec4 color;
uniform sampler2D one, two; uniform vec4 one1, two1; uniform vec2 one2, two2;
uniform vec3 inks[4]; uniform vec4 rows[${ROWS}]; uniform vec4 ends; uniform vec4 how;
vec4 ink(vec4 t, vec3 a, vec3 b) {
  return vec4(min(a * t.r + b * t.g + pow(vec3(t.b), vec3(1.3, 1.5, 1.)) + vec3(.0902, .0667, .1216) * (1. - max(t.r, max(t.g, t.b))), 1.), 1.) * t.a;
}
vec4 take(sampler2D sheet, vec4 from, vec2 foot, vec2 p) {
  vec2 q = floor(p + .5) + foot;
  return any(lessThan(q, vec2(0.))) || any(greaterThanEqual(q, from.zw)) ? vec4(0.) : texelFetch(sheet, ivec2(from.xy + q), 0);
}
float row(float y, vec2 own, vec2 now) { float v = (y - now.x) / max(.01, now.y - now.x); return v < 0. ? own.x + y - now.x : v > 1. ? own.y + y - now.y : mix(own.x, own.y, v); }
float along(float x, vec2 own, vec2 now) { float u = (x - now.x) / max(.01, now.y - now.x); return u < 0. ? own.x + x - now.x : u > 1. ? own.y + x - now.y : mix(own.x, own.y, u); }
float chance(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float t = how.x, blur = how.y; vec2 p = floor(at);
  vec2 now = mix(ends.xy, ends.zw, t); float ya = row(p.y, ends.xy, now), yb = row(p.y, ends.zw, now);
  vec2 a = rows[int(clamp(floor(ya + .5) - ends.x, 0., ends.y - ends.x))].xy, b = rows[int(clamp(floor(yb + .5) - ends.z, 0., ends.w - ends.z))].zw, ab = mix(a, b, t);
  float lead = blur * (.9 - .55 * abs(how.z)), tail = blur * (.9 + .55 * abs(how.z)), way = how.z < 0. ? -1. : 1.;
  vec4 sum = vec4(0.); float all = 0.;
  for (float k = -floor(lead); k <= tail; k++) {
    float much = k < 0. ? 1. + k / lead : 1. - k / max(tail, .01), x = p.x + k * way;
    float turns = clamp((t * 1.5 - .25 - chance(vec2(floor(x / 6.), floor(p.y / 2.))) * .55 - chance(vec2(p.y, 7.)) * .45) * 4. + .5, 0., 1.);
    vec4 c = vec4(0.);
    if (turns < 1.) c += ink(take(one, one1, one2, vec2(along(x, a, ab), ya)), inks[0], inks[1]) * (1. - turns);
    if (turns > 0.) c += ink(take(two, two1, two2, vec2(along(x, b, ab), yb)), inks[2], inks[3]) * turns;
    sum += c * much; all += much;
  }
  color = sum / all * how.w;
}`;

/** Draws the sign that is on its way into another one. */
export class Melt implements Pass {
  readonly #sheets: Sheets;
  #made: { program: () => Program | null; shape: WebGLVertexArrayObject } | null = null;
  readonly #rows = new Float32Array(ROWS * 4);
  /** What there is to draw in this picture. */
  now: Melted | null = null;
  constructor(sheets: Sheets) {
    this.#sheets = sheets;
  }

  draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1]): void {
    const { program, shape } = (this.#made ??= { program: programSoon(gl, V, F), shape: gl.createVertexArray() });
    const [built, now] = [program(), this.now];
    if (!built || !now) return;
    const [one, two] = [this.#sheets.drawn(now.from.name), this.#sheets.drawn(now.to.name)];
    if (!one || !two) return;
    const { own, at } = built;
    gl.bindVertexArray(shape);
    gl.useProgram(own);
    gl.uniform2f(at("screen"), Math.round(wide * ratio), Math.round(tall * ratio));
    const inks: number[] = [];
    const [left, right, top, low] = [[], [], [], []] as number[][] as [number[], number[], number[], number[]];
    for (const [k, { shown: { name, step }, drawn }] of [{ shown: now.from, drawn: one }, { shown: now.to, drawn: two }].entries()) {
      const { w, h, x, y, cols, order, area } = SHEETS[name]!;
      const [called, picture] = [["one", "two"][k]!, order[step]!];
      gl.activeTexture(k === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, drawn.texture);
      gl.uniform1i(at(called), k);
      gl.uniform4f(at(`${called}1`), (picture % cols) * w, Math.floor(picture / cols) * h, w, h);
      gl.uniform2f(at(`${called}2`), x, y);
      inks.push(...INKS[area][0], ...INKS[area][1]);
      left.push(-x);
      right.push(w - x);
      top.push(-y);
      low.push(h - y);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform3fv(at("inks"), inks);
    for (let y = 0; y < ROWS; y += 1) this.#rows.set([one.outline.rows[y * 2]!, one.outline.rows[y * 2 + 1]!, two.outline.rows[y * 2]!, two.outline.rows[y * 2 + 1]!], y * 4);
    gl.uniform4fv(at("rows"), this.#rows);
    gl.uniform4f(at("ends"), one.outline.top, one.outline.low, two.outline.top, two.outline.low);
    gl.uniform4f(at("how"), now.t, now.blur, now.lean, now.seen);
    const [from, head] = [Math.min(...left) - ROUND, Math.min(...top)];
    gl.uniform4f(at("box"), from, head, Math.max(...right) + ROUND - from, Math.max(...low) - head);
    // While it is blurred its pixels may have any size, and at rest each is a whole number of those of the screen.
    gl.uniform3f(at("foot"), Math.round(now.x * ratio), Math.round(now.y * ratio), Math.max(1, now.cell * ratio));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
