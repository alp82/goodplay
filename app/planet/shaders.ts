import { HIGHEST_PEAK } from "../../core/planet/address.ts";

/** So many games stand in a row of the tables that the graphics card reads. */
export const TABLE = 256;
/** How far the best covers stand out of the ground, in radii. */
export const RISE = 0.03;

/** Draws one cover for each entry of `who`. Where it hangs now, its color and how much it was found are read from tables (`crowd.ts`). */
export const COVERS = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec2 corner;
layout(location=1) in uvec2 who;
uniform highp sampler2D places;
uniform highp sampler2D looks;
uniform highp sampler2D states;
uniform mat4 view;
uniform vec3 eye;
uniform float landed;
uniform float lift;
uniform vec2 risen[2];
uniform vec2 cover;
uniform vec2 sheet;
uniform float ground;
out vec2 uv; out vec2 cell; out float light; out float glow; out float edge; out float back; out vec3 plain;
void main() {
  int own = int(who.x);
  ivec2 at = ivec2(own % ${TABLE}, own / ${TABLE});
  vec4 place = texelFetch(places, at, 0);
  vec4 look = texelFetch(looks, at, 0);
  vec4 state = texelFetch(states, at, 0);
  float found = state.x;
  vec3 up = place.xyz;
  float seed = fract(sin(float(own) * 12.9898) * 43758.5453);
  float peak = look.a * 255. / ${HIGHEST_PEAK}.;
  float risenBy = (abs(risen[0].x - float(own)) < .5 ? risen[0].y : 0.) + (abs(risen[1].x - float(own)) < .5 ? risen[1].y : 0.);
  float t = clamp(landed * 1.34 - seed * .34, 0., 1.); t = 1. - pow(1. - t, 4.);
  // On a planet of its own there are no mountains.
  float far = state.y * (1. + peak * ${RISE} * ground + lift + risenBy * .013 + found * seed * .006);
  vec3 east = normalize(cross(vec3(0., 1., 0.), up)), north = cross(up, east);
  float h = place.w * (.955 + peak * .06 * ground + risenBy * .09) * mix(.6, 1., t);
  float swing = (1. - t) * (.9 + seed * 1.7);
  vec3 from = up * (far + (1. - t) * (.06 + seed * .75));
  float c = cos(swing), s = sin(swing); from = vec3(c * from.x + s * from.z, from.y, -s * from.x + c * from.z);
  vec3 point = from + east * corner.x * h * .75 + north * corner.y * h;
  float facing = dot(up, normalize(eye - up * far));
  gl_Position = place.w < .0004 || (t >= 1. && facing < .05) ? vec4(2., 2., 2., 1.) : view * vec4(point, 1.);
  cell = corner; plain = look.rgb;
  float size = float(who.y >> 16u) + 1.;
  vec2 slot = vec2(float(who.y & 255u), float((who.y >> 8u) & 255u));
  vec2 inside = vec2(corner.x * .5 + .5, .5 - corner.y * .5);
  uv = cover.x > 0. ? (slot * cover + .5 + inside * (cover * size - 1.)) / sheet : inside;
  light = mix(1., smoothstep(-.08, .62, facing), t * t); light = mix(light, min(1., light * 1.5 + .18), found);
  glow = risenBy; edge = smoothstep(.34, .06, facing) * step(1., t) * (1. - found * .7); back = state.w * (1. - found);
}`;

export const COVER_COLORS = `#version 300 es
precision highp float;
in vec2 uv; in vec2 cell; in float light; in float glow; in float edge; in float back; in vec3 plain;
uniform float pictured;
uniform sampler2D picture;
uniform float dim;
uniform vec3 tint;
out vec4 color;
void main() {
  vec3 c = mix(plain, texture(picture, uv).rgb, pictured);
  vec2 q = abs(cell * vec2(.75, 1.)) - (vec2(.75, 1.) - .085); float d = length(max(q, 0.)) - .085; float w = max(fwidth(d), .0001);
  if (1. - smoothstep(-w, w * .2, d) < .5) discard;
  float rim = smoothstep(-.03 - w, -.004, d) * (1. - smoothstep(.02, .16, w));
  c = mix(c, vec3(1.), rim * (.16 + glow * .7));
  c *= mix(.1, 1., light); c = mix(vec3(.09, .067, .122) * .8, c, .12 + .88 * light);
  c *= mix(1., dim, 1. - glow);
  c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(.2, .16, .27) + vec3(.026, .018, .04), back * (1. - glow * .8));
  // The air lies over what one sees from the side.
  color = vec4(mix(c, tint * mix(1.25, .7, back), edge * .9), 1.);
}`;

/** The sky, the air around the planet, and a few stars. */
export const SKY = `#version 300 es
layout(location=0) in vec2 corner; out vec2 at; void main() { at = corner; gl_Position = vec4(corner, .9999, 1.); }`;

export const SKY_COLORS = `#version 300 es
precision highp float;
in vec2 at; uniform vec3 planet; uniform vec2 size; uniform vec3 tint; uniform float landed; out vec4 color;
float star(vec2 p) { vec2 i = floor(p), f = fract(p) - .5; float r = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5); return r > .965 ? smoothstep(.09, .0, length(f + (r - .98) * 14.)) * (r - .96) * 14. : 0.; }
void main() {
  vec2 p = at * size * .5; float d = length(p - planet.xy) / planet.z;
  vec3 night = vec3(.09, .067, .122); float air = exp(-max(d - 1., 0.) * 5.5) * landed;
  vec3 c = night * (.55 + .45 * air) + tint * air * .55; c += tint * smoothstep(1.035, 1., d) * .5 * landed;
  c += vec3(.75, .7, .9) * star(p * .045 + planet.xy * .002) * smoothstep(1.02, 1.3, d) * .5;
  // Between the covers it is dark, and at the edge they lie in the air.
  if (d < 1.) c = mix(mix(c, night * .35, smoothstep(.1, .8, landed)), tint * 1.25, smoothstep(.93, 1., d) * .9);
  color = vec4(c, 1.);
}`;

export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const made = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error("The graphics card has gone away");
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "A shader is wrong");
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) ?? "The shaders don't fit together");
  return made;
}

/** Finds each uniform once. */
export function uniformsOf(gl: WebGL2RenderingContext, own: WebGLProgram): (name: string) => WebGLUniformLocation | null {
  const known = new Map<string, WebGLUniformLocation | null>();
  return (name) => {
    if (!known.has(name)) known.set(name, gl.getUniformLocation(own, name));
    return known.get(name) ?? null;
  };
}
