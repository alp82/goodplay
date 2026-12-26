import type { Glass, Pass } from "./glass.ts";
import type { Color } from "./looks.ts";
import { makeProgram, type Program } from "./programs.ts";

/** A part of a ring of light, which begins at the top and goes round to the right. */
export interface RingLook {
  x: number;
  y: number;
  r: number;
  /** Half of how broad it is. */
  half: number;
  /** How much of it is there, from 0 to 1. */
  part: number;
  tint: Color;
  alpha: number;
}
const V = `#version 300 es
uniform vec2 size; uniform vec4 ring; out vec2 at;
void main() { at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (ring.z + ring.w * 4. + 8.); vec2 q = ring.xy + at; gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.); }`;
const F = `#version 300 es
precision highp float; in vec2 at; out vec4 color; uniform vec4 ring; uniform vec4 tint; uniform float part; uniform float ratio;
void main() {
  float r = ring.z, l = length(at), turn = atan(at.x, -at.y); turn += turn < 0. ? 6.2831853 : 0.;
  // Round at both ends.
  float end = part * 6.2831853, over = max(turn - end, 0.); over = min(over, 6.2831853 - turn);
  float d = length(vec2(part >= .999 ? 0. : over * r, l - r)) - ring.w;
  float on = clamp(.5 - d * ratio, 0., 1.), glow = exp(-max(d, 0.) / (ring.w * 2.)) * (1. - on);
  color = (vec4(mix(tint.rgb, vec3(1.), .3), 1.) * on + vec4(tint.rgb * .34, .12) * glow) * tint.w;
}`;

export class Rings implements Pass {
  readonly #glass: Glass;
  #list: RingLook[] = [];
  #next = 0;
  #made: { program: Program; shape: WebGLVertexArrayObject } | null = null;
  constructor(glass: Glass) {
    this.#glass = glass;
  }
  begin(): void {
    [this.#list, this.#next] = [[], 0];
  }
  put(ring: RingLook): void {
    const { down, seen } = this.#glass.comes;
    if (ring.alpha * seen < 0.004 || ring.part <= 0) return;
    this.#list.push({ ...ring, y: ring.y + down, alpha: ring.alpha * seen });
    this.#glass.add(this);
  }
  draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1]): void {
    const { program: { own, at }, shape } = (this.#made ??= { program: makeProgram(gl, V, F), shape: gl.createVertexArray() });
    const ring = this.#list[this.#next++];
    if (!ring) return;
    gl.bindVertexArray(shape);
    gl.useProgram(own);
    gl.uniform2f(at("size"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform4f(at("ring"), ring.x, ring.y, ring.r, ring.half);
    gl.uniform4f(at("tint"), ...ring.tint, ring.alpha);
    gl.uniform1f(at("part"), ring.part);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
