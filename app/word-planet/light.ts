import type { Glass } from "./paint/glass.ts";
import type { Color } from "./paint/looks.ts";
import { makeProgram, type Program } from "./paint/programs.ts";
import type { Point } from "./play.ts";

/**
 * Light that runs: lines with a hot head and a long tail, and single sparks. One small program and one order to the graphics side for all of it.
 *
 *   light.begin()                                    once in every picture
 *   light.line(path, from, to, { … })                along a path from 0 to 1. The head is at `to`
 *   light.spark({ x, y, r, … }, color, alpha)        a soft point
 *   light.put()                                      what came since the last `put` lies here in the order of the picture
 */
export type Path = (t: number, out: Point) => void;
export interface LineLook {
  color: Color;
  alpha?: number;
  /** Half of how far its light reaches to the sides, in pixels. */
  wide?: number;
  /** How thick its hot middle is. */
  core?: number;
  /** How much it darkens what lies around it, so that it can be seen on covers, 0 to 1. */
  shade?: number;
  /** 1 gives a tail, 0 a line that is as bright everywhere and soft at both ends. */
  tail?: number;
}
interface Ink {
  color: Color;
  alpha: number;
  wide: number;
  how: number;
  shade: number;
}
const [MOST, EACH, STEPS] = [16000, 11, 36];
const V = `#version 300 es
precision highp float; layout(location=0) in vec4 place; layout(location=1) in vec4 ink; layout(location=2) in vec3 how; uniform vec2 size; out vec2 at; out vec4 color1; flat out vec3 what;
void main() { at = place.zw; color1 = ink; what = how; gl_Position = vec4(place.x / size.x * 2. - 1., 1. - place.y / size.y * 2., 0., 1.); }`;
const F = `#version 300 es
precision highp float; in vec2 at; in vec4 color1; flat in vec3 what; out vec4 color;
void main() {
  if (what.x < 0.) { // A spark: a hot point in a soft one.
    float d = length(at); float soft = pow(max(0., 1. - d), 2.4), hot = smoothstep(.42, .0, d);
    color = vec4((color1.rgb * soft * .6 + mix(color1.rgb, vec3(1.), .8) * hot) * color1.a, soft * what.z * color1.a); return;
  }
  float away = abs(at.y) * what.x, tail = what.y > .99 ? pow(at.x, 2.1) : smoothstep(0., .22, at.x) * smoothstep(1., .78, at.x);
  float thick = max(.6, what.y > .99 ? (what.y - 1.) * 8. : what.y * 16.) * mix(.55, 1., at.x);
  float hot = exp(-away * away / (thick * thick)), near = exp(-away / (what.x * .13)), wide = exp(-away / (what.x * .3)) * (1. - abs(at.y));
  vec3 c = mix(color1.rgb, vec3(1.), .35 + .6 * at.x * tail) * hot * 1.05 + color1.rgb * (near * .5 + wide * .2) * (1. - at.y * at.y);
  color = vec4(c * tail * color1.a, wide * what.z * tail * color1.a);
}`;

export class Light {
  readonly #glass: Glass;
  readonly #data = new Float32Array(MOST * EACH);
  #count = 0;
  #from = 0;
  #isNew = false;
  #made: { program: Program; shape: WebGLVertexArrayObject; buffer: WebGLBuffer } | null = null;
  readonly #a: Point = { x: 0, y: 0 };
  readonly #b: Point = { x: 0, y: 0 };
  constructor(glass: Glass) {
    this.#glass = glass;
  }
  begin() {
    [this.#count, this.#from, this.#isNew] = [0, 0, true];
    // Used once before it is needed, because the first use is slow.
    if (this.#glass.frame < 4) {
      this.spark({ x: -99, y: -99, r: 2 }, [1, 1, 1], 0.01);
      this.put();
    }
  }
  #point(x: number, y: number, u: number, v: number, { color, alpha, wide, how, shade }: Ink) {
    const [d, o] = [this.#data, this.#count * EACH];
    d[o] = x; d[o + 1] = y; d[o + 2] = u; d[o + 3] = v; d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = alpha; d[o + 8] = wide; d[o + 9] = how; d[o + 10] = shade;
    this.#count += 1;
  }
  line(path: Path, from: number, to: number, { color, alpha = 1, wide = 30, core = 1.6, tail = 1, shade = 0 }: LineLook) {
    if (alpha < 0.004 || Math.abs(to - from) < 0.0005 || this.#count + STEPS * 2 + 6 > MOST) return;
    // How thick the middle is and whether it has a tail go in one number.
    const how = (tail > 0.5 ? 1 : 0) + Math.min(7.9, core) / (tail > 0.5 ? 8 : 16);
    const ink = { color, alpha, wide, how, shade };
    const [a, b] = [this.#a, this.#b];
    for (let k = 0; k <= STEPS; k += 1) {
      const t = k / STEPS;
      const s = from + (to - from) * t;
      path(s, a);
      path(s + (to - from) * 0.01, b);
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const far = Math.hypot(dx, dy) || 1;
      const [nx, ny] = [(-dy / far) * wide, (dx / far) * wide];
      this.#point(a.x + nx, a.y + ny, t, -1, ink);
      // Two of the same begin and end a strip, so that all of them are one order.
      if (k === 0) this.#point(a.x + nx, a.y + ny, t, -1, ink);
      this.#point(a.x - nx, a.y - ny, t, 1, ink);
      if (k === STEPS) this.#point(a.x - nx, a.y - ny, t, 1, ink);
    }
  }
  /** `long` is how many times as long as high it is. */
  spark({ x, y, r, turn = 0, long = 1 }: Point & { r: number; turn?: number; long?: number }, color: Color, alpha: number, shade = 0) {
    if (alpha < 0.004 || this.#count + 6 > MOST) return;
    const ink = { color, alpha, wide: -1, how: 0, shade };
    const [c, s] = [Math.cos(turn) * r, Math.sin(turn) * r];
    const [lx, ly] = [c * long, s * long];
    this.#point(x - lx + s, y - ly - c, -1, -1, ink);
    this.#point(x - lx + s, y - ly - c, -1, -1, ink);
    this.#point(x + lx + s, y + ly - c, 1, -1, ink);
    this.#point(x - lx - s, y - ly + c, -1, 1, ink);
    this.#point(x + lx - s, y + ly + c, 1, 1, ink);
    this.#point(x + lx - s, y + ly + c, 1, 1, ink);
  }
  put() {
    const [from, to] = [this.#from, this.#count];
    this.#from = to;
    if (to > from) this.#glass.add({ draw: (gl, { wide, tall }) => this.#draw(gl, [wide, tall], [from, to]) });
  }
  #draw(gl: WebGL2RenderingContext, size: readonly [wide: number, tall: number], [from, to]: readonly [number, number]) {
    if (!this.#made) {
      const program = makeProgram(gl, V, F);
      const [shape, buffer] = [gl.createVertexArray(), gl.createBuffer()];
      gl.bindVertexArray(shape);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.#data.byteLength, gl.STREAM_DRAW);
      for (const [k, [many, at]] of ([[4, 0], [4, 16], [3, 32]] as const).entries()) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribPointer(k, many, gl.FLOAT, false, EACH * 4, at);
      }
      this.#made = { program, shape, buffer };
    }
    const { program: { own, at }, shape, buffer } = this.#made;
    gl.bindVertexArray(shape);
    if (this.#isNew) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.#data, 0, this.#count * EACH);
      this.#isNew = false;
    }
    gl.useProgram(own);
    gl.uniform2f(at("size"), ...size);
    gl.drawArrays(gl.TRIANGLE_STRIP, from, to - from);
  }
}
