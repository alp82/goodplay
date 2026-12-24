import type { Sight } from "../../moments.ts";
import type { Pass } from "../../paint/glass.ts";
import type { Color } from "../../paint/looks.ts";
import { type Program, programSoon } from "../../paint/programs.ts";
import type { Hit } from "../../play.ts";
import { smooth } from "../../play.ts";
import { INKS } from "../colors.ts";

/** For so many seconds it passes over a cover. */
const PASSES = 1.15;
/** From this height on covers are large enough for it. */
const FROM = 1.9;

const V = `#version 300 es
uniform vec2 screen; uniform vec4 box; uniform vec2 how; out vec2 at;
void main() {
  at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (box.zw * .5 + 5.); float c = cos(how.x), s = sin(how.x); vec2 q = box.xy + vec2(at.x * c - at.y * s, at.x * s + at.y * c);
  gl_Position = vec4(q.x / screen.x * 2. - 1., 1. - q.y / screen.y * 2., 0., 1.);
}`;
/** It is seen on the edge of the glass, and as a breath on its face. */
const F = `#version 300 es
precision highp float; in vec2 at; uniform vec4 box; uniform vec2 how; uniform vec3 ink; uniform float ratio; out vec4 color;
void main() {
  float r = clamp(.03 * box.z, 3., 11.); vec2 q = abs(at) - box.zw * .5 + r; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  vec2 way = normalize(vec2(1., .62)); float s = dot(at, way) / dot(box.zw * .5, way), off = (s - how.y) * box.z;
  float near = exp(-off * off / (box.z * box.z * .045)), hot = exp(-off * off / (box.z * box.z * .008));
  float rim = exp(-(d + .7) * (d + .7) / .8), air = exp(-max(d, 0.) / 1.6) * step(0., d), inside = clamp(.5 - d * ratio, 0., 1.);
  color = vec4(mix(ink, vec3(1.), .45 + .5 * hot) * (rim * (near * .7 + hot * .9) + air * (hot * .55 + near * .2)) + vec3(1.) * inside * (hot * .05 + near * .025), 0.);
}`;

/** A light passes once over the edge of a cover that somebody means, as over a piece of glass. */
export class Glint implements Pass {
  #game = -1;
  /** For how many seconds it does so. */
  #t = PASSES;
  #box: Hit = { game: -1, x: 0, y: 0, w: 0 };
  #ink: Color = [1, 1, 1];
  #made: { program: () => Program | null; shape: WebGLVertexArrayObject } | null = null;

  tick({ meant, z, since, word }: Sight): void {
    const hit = z > FROM ? meant : null;
    if (hit && hit.game !== this.#game) this.#t = 0;
    this.#game = hit?.game ?? -1;
    this.#t = hit ? this.#t + since / 1000 : PASSES;
    if (hit) [this.#box, this.#ink] = [hit, INKS[word.area][0]];
  }
  get isSeen(): boolean {
    return this.#t < PASSES;
  }

  draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1]): void {
    const { program, shape } = (this.#made ??= { program: programSoon(gl, V, F), shape: gl.createVertexArray() });
    const built = program();
    if (!built) return;
    const { own, at } = built;
    if (!this.isSeen) return;
    const { x, y, w, turn = 0 } = this.#box;
    const u = this.#t / PASSES;
    gl.useProgram(own);
    gl.bindVertexArray(shape);
    gl.uniform2f(at("screen"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform4f(at("box"), x, y, w, w / 0.75);
    gl.uniform2f(at("how"), turn, -1.5 + 3 * (0.25 * u + 0.75 * smooth(0, 1, u)));
    gl.uniform3f(at("ink"), ...this.#ink);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
