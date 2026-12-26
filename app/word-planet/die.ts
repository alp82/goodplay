import type { Glass, Pass } from "./paint/glass.ts";
import type { Color } from "./paint/looks.ts";
import { makeProgram, type Program } from "./paint/programs.ts";
import { clamp, type Point } from "./play.ts";

/**
 * A die of dark glass, lit like the moons. Its six sides have the colors of the areas. It is what throws the wheels, so it jumps, tumbles and comes to rest as they do.
 *
 *   die.throw(face, color, seconds)   up it goes, and after so many seconds it lies with that side up, in that color
 *   die.tick(since, { … })            once in every picture
 *   die.draw()                        at `x`, `y`, in the order of the picture
 */
type Turn = [x: number, y: number, z: number, w: number];
export const DIE_V = `#version 300 es
layout(location=0) in vec2 corner; uniform vec2 size; uniform vec4 place; out vec2 at;
void main() { at = corner * 2.6; vec2 q = place.xy + at * place.z; gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.); }`;
export const DIE_F = `#version 300 es
precision highp float; in vec2 at; uniform vec4 place; uniform mat3 turn; uniform vec3 inks[6]; uniform vec3 how; uniform float ratio; out vec4 color;
const float HALF = .70, ROUND = .17;
float box(vec3 p) { vec3 q = abs(p) - (HALF - ROUND); return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - ROUND; }
float pip(vec2 p, vec2 at1) { return length(p - at1); }
float pips(float many, vec2 p) {
  float d = 9., a = .33;
  if (many == 1. || many == 3. || many == 5.) d = pip(p, vec2(0.));
  if (many > 1.5) d = min(d, min(pip(p, vec2(a)), pip(p, vec2(-a))));
  if (many > 3.5) d = min(d, min(pip(p, vec2(a, -a)), pip(p, vec2(-a, a))));
  if (many > 5.5) d = min(d, min(pip(p, vec2(a, 0.)), pip(p, vec2(-a, 0.))));
  return d;
}
void main() {
  vec2 v = vec2(at.x, -at.y); float px = 1. / (place.z * ratio), far = length(v);
  vec3 from = turn * vec3(v, 3.), way = turn * vec3(0., 0., -1.); float t = 1.6, least = 9., d = 0.; bool on = false;
  if (far < 1.35) for (int k = 0; k < 40; k++) { d = box(from + way * t); least = min(least, d); if (d < .0012) { on = true; break; } t += d; if (t > 4.6) break; }
  else least = far - 1.;
  float edge = on ? 1. : clamp(1. - least / (px * 1.4), 0., 1.);
  // A dark breath around it, so that it can be seen on anything, and light when somebody means it.
  float around = max(least, 0.); vec3 glow = mix(vec3(.62, .5, .95), vec3(1.), .1);
  vec4 back = vec4(glow * (how.x * .5 + how.y * .4) * exp(-around * 3.6), .62 * exp(-around * 2.6)) * smoothstep(2.6, 1.7, far);
  vec3 c = vec3(0.);
  if (edge > 0.) {
    vec3 p = from + way * t; vec2 e = vec2(.002, 0.);
    vec3 n = normalize(vec3(box(p + e.xyy) - box(p - e.xyy), box(p + e.yxy) - box(p - e.yxy), box(p + e.yyx) - box(p - e.yyx)));
    vec3 seen = n * turn; // back to where one looks from
    vec3 sun = normalize(vec3(-.42, .72, .56)); float day = max(dot(seen, sun), 0.), rim = pow(1. - max(seen.z, 0.), 2.6);
    c = vec3(.105, .08, .15) + vec3(.30, .24, .42) * day * day + vec3(.07, .055, .11) * max(seen.y, 0.);
    c += vec3(.8, .72, 1.) * (rim * .5 + pow(max(dot(reflect(-sun, seen), vec3(0., 0., 1.)), 0.), 34.) * .55);
    // Light that is caught along its edges.
    vec3 a = abs(n); float flat1 = max(a.x, max(a.y, a.z)); c += vec3(.72, .62, .95) * (1. - smoothstep(.72, .985, flat1)) * (.16 + .62 * day);
    int face; vec2 q;
    if (a.x >= a.y && a.x >= a.z) { face = p.x > 0. ? 0 : 5; q = p.yz; } else if (a.y >= a.z) { face = p.y > 0. ? 1 : 4; q = p.zx; } else { face = p.z > 0. ? 2 : 3; q = p.xy; }
    float dot1 = pips(float(face + 1), q / HALF * .86), soft = px * 1.3; vec3 ink = inks[face];
    float bowl = smoothstep(.17 + soft, .17 - soft, dot1), lit = .74 + .5 * day + how.y * .8 + how.x * .3;
    c = mix(c, ink * lit + vec3(1.) * .22 * smoothstep(.12, 0., dot1), bowl * smoothstep(.9, .97, flat1));
    c += ink * exp(-max(dot1 - .15, 0.) * 9.) * (.10 + .3 * how.y) * (1. - bowl);
  }
  color = (vec4(c, 1.) * edge + back * (1. - edge)) * how.z;
}`;
const times = (a: Turn, b: Turn): Turn => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const around = (x: number, y: number, z: number, by: number): Turn => {
  const far = Math.hypot(x, y, z) || 1;
  const s = Math.sin(by / 2) / far;
  return [x * s, y * s, z * s, Math.cos(by / 2)];
};
/** How it has to be turned so that a side looks at whoever looks at it. */
const FACES: Turn[] = [around(0, 1, 0, -Math.PI / 2), around(1, 0, 0, Math.PI / 2), [0, 0, 0, 1], around(0, 1, 0, Math.PI), around(1, 0, 0, -Math.PI / 2), around(0, 1, 0, Math.PI / 2)];
/** It lies with that side up, leaning towards whoever looks at it, so that one sees two more. */
const LEAN = times(around(1, 0, 0, -0.88), around(0, 0, 1, 0.7));

export class Die {
  readonly #glass: Glass;
  readonly #inks = new Float32Array(18);
  readonly #matrix = new Float32Array(9);
  readonly #colors: Color[];
  #turn: Turn;
  #aim: Turn;
  /** How it turns now, around the three axes, a second. */
  readonly #spin = [0, 0, 0];
  #high = 0;
  #speed = 0;
  /** In seconds: how long it still tumbles freely. */
  #free = 0;
  #hover = 0;
  #flash = 0;
  #time = 0;
  x = 0;
  y = 0;
  r = 22;
  alpha = 1;
  isOver = false;
  /** A hint gives it a push, from 0 to 1. */
  poke = 0;
  #made: { program: Program; shape: WebGLVertexArrayObject } | null = null;
  constructor(glass: Glass, colors: Color[], face: number) {
    [this.#glass, this.#colors] = [glass, colors];
    this.#turn = this.#aim = times(LEAN, FACES[face]!);
    this.#ink(-1, colors[0]!);
  }
  #ink(face: number, color: Color) {
    for (let k = 0; k < 6; k += 1) this.#inks.set(k === face ? color : this.#colors[k]!, k * 3);
  }
  isAt(at: Point, more = 14) {
    return this.alpha > 0.4 && Math.hypot(at.x - this.x, at.y - this.y) < this.r * 1.1 + more;
  }
  /** How high it is above where it lies. */
  get high() {
    return this.#high * (this.r / 22) * 0.9;
  }
  throw(face: number, color: Color, seconds: number, isCalm: boolean) {
    this.#aim = times(LEAN, FACES[face]!);
    this.#ink(face, color);
    this.#flash = 0;
    if (isCalm) return void (this.#turn = this.#aim);
    this.#free = seconds * 0.62;
    this.#speed = Math.max(this.#speed, 0) + 640 + Math.random() * 90;
    const way = Math.random() * 2 * Math.PI;
    const fast = 15 + Math.random() * 6;
    [this.#spin[0], this.#spin[1], this.#spin[2]] = [Math.cos(way) * fast, Math.sin(way) * fast, (Math.random() - 0.5) * 9];
  }
  /** The area that it shows has come to rest. */
  flash() {
    this.#flash = 1;
  }
  tick(since: number) {
    const s = Math.min(0.034, since / 1000);
    this.#time += s;
    this.#hover += ((this.isOver ? 1 : 0) - this.#hover) * (1 - Math.exp(-s / 0.07));
    this.#flash *= Math.exp(-s / 0.5);
    // Up and down again, lower each time.
    if (this.#high > 0 || this.#speed > 0) {
      this.#speed -= 2300 * s;
      this.#high += this.#speed * s;
      if (this.#high <= 0) {
        const hit = -this.#speed;
        [this.#high, this.#speed] = [0, hit > 130 ? hit * 0.42 : 0];
        if (this.#free > 0) this.#spin[0]! *= -0.7;
      }
    }
    this.#free = Math.max(0, this.#free - s);
    if (this.#free === 0) {
      // From here on it wants to lie as it should, as if it had weight on one side.
      let [x, y, z, w] = times(this.#aim, [-this.#turn[0], -this.#turn[1], -this.#turn[2], this.#turn[3]]);
      if (w < 0) [x, y, z, w] = [-x, -y, -z, -w];
      const sine = Math.hypot(x, y, z);
      const by = sine < 1e-5 ? 0 : (2 * Math.atan2(sine, w)) / sine;
      for (const [k, away] of [x, y, z].entries()) this.#spin[k] = this.#spin[k]! + (away * by * 190 - this.#spin[k]! * 15) * s;
    }
    const [x, y, z] = this.#spin as [number, number, number];
    const fast = Math.hypot(x, y, z);
    if (fast > 1e-4) this.#turn = times(around(x, y, z, fast * s), this.#turn);
    const far = Math.hypot(...this.#turn);
    this.#turn = this.#turn.map((part) => part / far) as Turn;
  }
  draw(pointer: Point | null, isCalm: boolean) {
    const { x, r } = this;
    const { down, seen } = this.#glass.comes;
    const [y, alpha] = [this.y + down, this.alpha * seen];
    if (alpha < 0.01) return;
    // It floats a little, and turns to whoever comes close.
    const [dx, dy] = pointer && this.#hover > 0.01 ? [clamp((pointer.x - x) / 60, -1, 1) * this.#hover, clamp((pointer.y - y) / 60, -1, 1) * this.#hover] : [0, 0];
    const sway = isCalm ? 0 : 1;
    const own = times(times(around(1, 0, 0, dy * 0.34 + 0.05 * sway * Math.sin(this.#time * 0.9) - this.poke * 0.75), around(0, 1, 0, dx * 0.4 + 0.09 * sway * Math.sin(this.#time * 0.63) + this.poke * 0.5)), this.#turn);
    const [a, b, c, w] = own;
    // Its rows. Read as columns they turn the other way around, which is what the painter needs.
    const m = this.#matrix;
    m[0] = 1 - 2 * (b * b + c * c); m[1] = 2 * (a * b - c * w); m[2] = 2 * (a * c + b * w);
    m[3] = 2 * (a * b + c * w); m[4] = 1 - 2 * (a * a + c * c); m[5] = 2 * (b * c - a * w);
    m[6] = 2 * (a * c - b * w); m[7] = 2 * (b * c + a * w); m[8] = 1 - 2 * (a * a + b * b);
    const [high, big] = [this.#high * (r / 22) * 0.9 + this.poke * r * 0.75, r * (1 + 0.1 * this.#hover + Math.min(0.35, this.#high / 420))];
    this.#glass.add({ draw: (gl, view) => this.#paint(gl, view, { place: [x, y - high, big, 0], how: [this.#hover + this.poke * 0.6, this.#flash, alpha] }) });
  }
  #paint(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1], { place, how }: { place: [number, number, number, number]; how: [number, number, number] }) {
    const { program: { own, at }, shape } = (this.#made ??= made(gl));
    gl.bindVertexArray(shape);
    gl.useProgram(own);
    gl.uniform2f(at("size"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform4f(at("place"), ...place);
    gl.uniformMatrix3fv(at("turn"), false, this.#matrix);
    gl.uniform3fv(at("inks"), this.#inks);
    gl.uniform3f(at("how"), ...how);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

function made(gl: WebGL2RenderingContext): { program: Program; shape: WebGLVertexArrayObject } {
  const program = makeProgram(gl, DIE_V, DIE_F);
  const [shape, buffer] = [gl.createVertexArray(), gl.createBuffer()];
  gl.bindVertexArray(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return { program, shape };
}
