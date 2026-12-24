import type { Pass } from "../../paint/glass.ts";
import type { Color } from "../../paint/looks.ts";
import { type Program, programSoon } from "../../paint/programs.ts";
import type { Point } from "../../play.ts";

/** How a line of light runs: its place, how bright it is there (both for -1 to 1), its color, and how thick it is in pixels. */
export interface Run {
  path: (u: number) => Point;
  strong: (u: number) => number;
  color: Color;
  thick: number;
}
/** For each corner: its place, how far to the side, how far along, color, how bright, how thick. */
const [EACH, STEPS, MOST] = [9, 72, 7];
const CORNERS = (STEPS + 1) * 2;
/** So far to both sides its air is seen, in pixels. */
const SIDE = 9;

const V = `#version 300 es
precision highp float; layout(location=0) in vec4 place; layout(location=1) in vec4 ink; layout(location=2) in float thick; uniform vec2 screen; out vec2 at; out vec4 paint; out float wide;
void main() { at = place.zw; paint = ink; wide = thick; gl_Position = vec4(place.x / screen.x * 2. - 1., 1. - place.y / screen.y * 2., 0., 1.); }`;
/** A hair with a hot middle, thinner towards its ends, and hardly any air around it. */
const F = `#version 300 es
precision highp float; in vec2 at; in vec4 paint; in float wide; uniform float ratio; out vec4 color;
void main() {
  float px = .5 / ratio, thick = max(wide, px), core = exp(-at.x * at.x / (thick * thick)) * wide / thick, air = exp(-abs(at.x) / 2.6) * (1. - smoothstep(6., 9., abs(at.x)));
  color = vec4(mix(paint.rgb, vec3(1.), .62) * core + paint.rgb * air * .2, 0.) * paint.a;
}`;

/** Lines of light, thin as a hair. They only add light, so nothing below them gets darker. */
export class Lines implements Pass {
  readonly #data = new Float32Array(MOST * CORNERS * EACH);
  #count = 0;
  #made: { program: () => Program | null; shape: WebGLVertexArrayObject; buffer: WebGLBuffer } | null = null;

  begin(): void {
    this.#count = 0;
  }
  get isEmpty(): boolean {
    return this.#count === 0;
  }
  put({ path, strong, color, thick }: Run): void {
    if (this.#count === MOST) return;
    const d = this.#data;
    let o = this.#count * CORNERS * EACH;
    for (let k = 0; k <= STEPS; k += 1) {
      const u = (k / STEPS) * 2 - 1;
      const [a, b] = [path(u - 0.004), path(u + 0.004)];
      const far = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const [nx, ny, much] = [-(b.y - a.y) / far, (b.x - a.x) / far, strong(u)];
      for (const side of [-SIDE, SIDE]) {
        d[o] = (a.x + b.x) / 2 + nx * side; d[o + 1] = (a.y + b.y) / 2 + ny * side; d[o + 2] = side; d[o + 3] = u;
        d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = Math.min(1.4, much); d[o + 8] = thick * (0.45 + 0.55 * Math.min(1, much));
        o += EACH;
      }
    }
    this.#count += 1;
  }

  draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1]): void {
    const { program, shape, buffer } = (this.#made ??= this.#make(gl));
    const built = program();
    if (!built) return;
    const { own, at } = built;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.#data, 0, this.#count * CORNERS * EACH);
    gl.useProgram(own);
    gl.bindVertexArray(shape);
    gl.uniform2f(at("screen"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    for (let k = 0; k < this.#count; k += 1) gl.drawArrays(gl.TRIANGLE_STRIP, k * CORNERS, CORNERS);
  }
  #make(gl: WebGL2RenderingContext) {
    const [shape, buffer] = [gl.createVertexArray(), gl.createBuffer()];
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.#data.byteLength, gl.DYNAMIC_DRAW);
    for (const [k, many, from] of [[0, 4, 0], [1, 4, 16], [2, 1, 32]] as const) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, many, gl.FLOAT, false, EACH * 4, from);
    }
    return { program: programSoon(gl, V, F), shape, buffer };
  }
}
