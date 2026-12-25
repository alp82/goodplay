import type { Glass, Pass } from "./glass.ts";
import type { Color } from "./looks.ts";
import { makeProgram, type Program } from "./programs.ts";

/** An arrow that lies bent on the ground, thin at its foot and with an open head. */
export interface ArrowLook {
  /** Its middle, and how it is turned there. */
  x: number;
  y: number;
  turn: number;
  /** Half of how long it is, and of how thick. */
  half: number;
  thick: number;
  /** 1 points to the right, and -1 to the left. */
  way: 1 | -1;
  tint: Color;
  alpha: number;
  /** How much light is around it. */
  glow: number;
}
/** Its height, the length of its head, and how far its ends lie below its middle, in halves of its length. */
const [HEAD, BENDS] = [0.42, 0.2];
export const ARROW_V = `#version 300 es
uniform vec2 size; uniform vec4 place; uniform vec4 how; out vec2 at;
void main() { at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (how.x + 26.); float c = cos(place.z), s = sin(place.z); vec2 q = place.xy + vec2(at.x * c - at.y * s, at.x * s + at.y * c); gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.); }`;
export const ARROW_F = `#version 300 es
precision highp float; in vec2 at; out vec4 color; uniform vec4 place; uniform vec4 how; uniform vec4 tint; uniform float ratio;
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
void main() {
  // The curve that everything here lies on is straight from here on.
  float half1 = how.x, thick = how.y; vec2 p = vec2(at.x * place.w, at.y - at.x * at.x / half1 * ${BENDS.toFixed(2)} + half1 * ${(BENDS / 2).toFixed(2)});
  vec2 tip = vec2(half1, 0.), wing = vec2(-1., 1.) * half1 * ${HEAD.toFixed(2)};
  float along = clamp((p.x + half1) / (2. * half1), 0., 1.);
  float shaft = line(p, -tip, tip) - thick * mix(.45, 1., along), head = min(line(p, tip, tip + wing), line(p, tip, tip + wing * vec2(1., -1.))) - thick;
  float on = max(clamp(.5 - shaft * ratio, 0., 1.) * smoothstep(-.1, .75, along), clamp(.5 - head * ratio, 0., 1.));
  float far = max(min(shaft + (1. - along) * 16., head), 0.);
  color = (vec4(tint.rgb, 1.) * on + vec4(tint.rgb * how.z * .4 * exp(-far / 7.), .34 * exp(-far / 9.)) * (1. - on)) * tint.w;
}`;

export class Arrow implements Pass {
  readonly #glass: Glass;
  #list: ArrowLook[] = [];
  #next = 0;
  #made: { program: Program; shape: WebGLVertexArrayObject } | null = null;
  constructor(glass: Glass) {
    this.#glass = glass;
  }
  begin(): void {
    [this.#list, this.#next] = [[], 0];
  }
  put(arrow: ArrowLook): void {
    if (arrow.alpha < 0.004) return;
    this.#list.push(arrow);
    this.#glass.add(this);
  }
  draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1]): void {
    const { program: { own, at }, shape } = (this.#made ??= { program: makeProgram(gl, ARROW_V, ARROW_F), shape: gl.createVertexArray() });
    const arrow = this.#list[this.#next++];
    if (!arrow) return;
    gl.bindVertexArray(shape);
    gl.useProgram(own);
    gl.uniform2f(at("size"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform4f(at("place"), arrow.x, arrow.y, arrow.turn, arrow.way);
    gl.uniform4f(at("how"), arrow.half, arrow.thick, arrow.glow, 0);
    gl.uniform4f(at("tint"), ...arrow.tint, arrow.alpha);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
