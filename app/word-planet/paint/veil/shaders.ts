import { PICK, SHEET } from "../cover-shaders.ts";
import { MIDDLE, SMALL } from "../sheets.ts";

// What hides a cover that would give a story away. Lengths are widths of the cover: it reaches from -0.5 to 0.5 across and from -0.667 to 0.667 down.

export const NOISE_V = `#version 300 es
void main() { gl_Position = vec4(float(gl_VertexID & 1) * 4. - 1., float(gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;
export const NOISE_F = `#version 300 es
precision highp float; precision highp int; out vec4 color;
vec2 way(ivec2 p, int seed) { p = p & 7; uint h = uint(p.x) * 1597u + uint(p.y) * 51749u + uint(seed) * 31337u; h = (h ^ (h >> 7)) * 2654435761u; h ^= h >> 15; h *= 2246822519u; float a = float(h >> 8) / 16777216. * 6.2831853; return vec2(cos(a), sin(a)); }
vec3 noise(vec2 x, int seed) {
  ivec2 i = ivec2(floor(x)); vec2 f = fract(x), u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
  vec2 ga = way(i, seed), gb = way(i + ivec2(1,0), seed), gc = way(i + ivec2(0,1), seed), gd = way(i + ivec2(1,1), seed);
  float va = dot(ga, f), vb = dot(gb, f - vec2(1,0)), vc = dot(gc, f - vec2(0,1)), vd = dot(gd, f - vec2(1,1));
  return vec3(va + u.x*(vb-va) + u.y*(vc-va) + u.x*u.y*(va-vb-vc+vd), ga + u.x*(gb-ga) + u.y*(gc-ga) + u.x*u.y*(ga-gb-gc+gd) + du * (u.yx*(va-vb-vc+vd) + vec2(vb,vc) - va));
}
void main() { vec2 p = gl_FragCoord.xy / 64.; color = vec4(noise(p, 1) * 1.5, noise(p, 2).x * 1.5); }`;

export const EYE = `
vec2 eye(vec2 p, float k, vec2 gaze, float line, float px) {
  float x = clamp(p.x, -1., 1.), h = 1. - x * x, low = mix(.34, .5, k), high = mix(.34, -.52, k);
  float past = max(abs(p.x) - 1., 0.);
  float da = length(vec2(past, (p.y - low * h) / sqrt(1. + 4. * low * low * x * x))), db = length(vec2(past, (p.y - high * h) / sqrt(1. + 4. * high * high * x * x)));
  float d = min(da, db);
  for (int i = -2; i <= 2; i++) {
    // The lashes hang down while it sleeps, and go up with the lid.
    float at1 = float(i) * .36, y = high * (1. - at1 * at1); vec2 root = vec2(at1, y), way1 = normalize(vec2(float(i) * .34, mix(1., -1., smoothstep(.15, .75, k)))) * mix(.34, 0., smoothstep(.1, .5, k));
    vec2 v = p - root; float t = clamp(dot(v, way1) / max(dot(way1, way1), .0001), 0., 1.); d = min(d, length(v - way1 * t));
  }
  float strokes = smoothstep(line + px, line - px, d);
  float open = smoothstep(high * h - px, high * h + px, p.y) * smoothstep(low * h + px, low * h - px, p.y) * step(abs(p.x), 1.);
  float r = length(p - gaze * vec2(.32, .14) - vec2(0., -.01 * k));
  return vec2(strokes, open * smoothstep(.31 + px, .31 - px, r));
}`;
export const EYE_V = `#version 300 es
layout(location=0) in vec2 corner; uniform vec2 size; uniform vec4 spot; out vec2 at;
void main() { at = corner * 1.7; float c = cos(spot.w), s = sin(spot.w); vec2 p = at * spot.z * .5, q = spot.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c); gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.); }`;
export const EYE_F = `#version 300 es
precision highp float; in vec2 at; uniform vec4 spot; uniform vec4 how; uniform vec4 paint; uniform float ratio; out vec4 color;
${EYE}
void main() {
  float px = 1. / (spot.z * .5 * ratio); vec2 one = eye(at, how.x, how.yz, .1, px);
  float on = max(one.x, one.y);
  float dark = how.w * .62 * smoothstep(1.65, .3, length(at * vec2(1., 1.35)));
  color = vec4(paint.rgb * on, max(on, dark * (1. - on))) * paint.w;
}`;

/** What the plate and the birds have in common. */
export const HEAD_V = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 box; layout(location=2) in vec4 shine; layout(location=3) in vec4 from; layout(location=4) in vec4 here; layout(location=5) in vec4 tone; layout(location=6) in float smear; layout(location=7) in vec4 state;
uniform vec2 size; uniform float ratio; uniform vec3 ball; uniform vec4 hand; uniform float T; uniform float calm; uniform sampler2D noise;
out vec2 at; out vec2 plane; flat out vec4 look; flat out float wide; flat out vec4 has; flat out vec4 own; flat out vec2 cells; flat out vec4 layer; flat out vec4 st; flat out vec4 hold; flat out vec2 spot;
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
${SHEET}
/** Where a place of the cover is seen. */
void put(vec2 p) {
  vec2 q = box.xy + rot(p, box.w) * box.z;
  if (ball.z > 0.) { plane = q / ball.z; float far = length(plane); q = ball.xy + (far > .0001 ? plane / far * sin(min(far, 1.5708)) : plane) * ball.z; }
  else plane = vec2(0.);
  gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.);
}
void ready() {
  look = shine; wide = box.z; has = here; own = tone; st = state; spot = box.xy;
  float smallSheet = sheetOf(from.x, ${SMALL.each}.), middleSheet = sheetOf(from.y, ${MIDDLE.each}.);
  layer = vec4(smallSheet, middleSheet, from.z, from.w); cells = vec2(from.x - smallSheet * ${SMALL.each}., from.y - middleSheet * ${MIDDLE.each}.);
  vec2 h = hand.xy;
  if (ball.z > 0.) { vec2 v = (h - ball.xy) / ball.z; float l = min(length(v), .9999); h = (l > .0001 ? v / length(v) * asin(l) : v) * ball.z; spot = ball.xy + box.xy; }
  vec2 m = rot((h - box.xy) / box.z, -box.w), past = max(abs(m) - vec2(.5, .666667), 0.);
  hold = vec4(m, hand.z * smoothstep(.5, 0., length(past)) * (1. - calm), smear);
}
`;
export const HEAD_F = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 at; in vec2 plane; flat in vec4 look; flat in float wide; flat in vec4 has; flat in vec4 own; flat in vec2 cells; flat in vec4 layer; flat in vec4 st; flat in vec4 hold; flat in vec2 spot;
uniform sampler2DArray small; uniform sampler2DArray middle; uniform sampler2DArray sharp; uniform sampler2DArray large; uniform sampler2D noise;
uniform vec2 size; uniform float ratio; uniform vec3 ball; uniform vec4 clips[8]; uniform float round; uniform float T; uniform float calm; uniform vec4 hand;
out vec4 color;
${PICK}
${EYE}
float px;
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
vec4 nz(vec2 p, float f) { return textureLod(noise, p * f / 8., log2(max(px * f * 64., 1.))); }
/** The cover itself with its lit edge, as it is without a veil. */
vec4 cover(vec2 p, vec2 dx, vec2 dy) {
  float r = clamp(.03, 3. / wide, 11. / wide), d = edge(p, r), inside = clamp(.5 - d / px, 0., 1.);
  if (inside <= 0.) return vec4(0.);
  vec3 c = pick(p, dx / vec2(1., 1.333333), dy / vec2(1., 1.333333)) * look.y;
  c += smoothstep(-2.2 / wide, 0., d) * (.13 * look.y + look.z * .75);
  return vec4(c, 1.) * inside;
}
float shade(vec2 p) { vec2 q = abs(p - vec2(0., .035)) - vec2(.47, .64) + .05; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .05; return look.w * .62 * pow(clamp(1. - d / .12, 0., 1.), 2.2); }
vec4 over(vec4 a, vec4 b) { return a + b * (1. - a.a); }
void done(vec4 c) {
  if (ball.z > 0.) {
    float l = length(plane), shut = smoothstep(1.56, 1.4, l);
    vec3 up = vec3(l > .0001 ? plane / l * sin(min(l, 1.57)) : plane, cos(min(l, 1.57)));
    c.rgb *= mix(1., .5 + .66 * max(dot(up, normalize(vec3(-.42, -.62, .66))), 0.), round);
    vec2 here = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
    for (int i = 0; i < 8; i++) if (clips[i].w != 0.) shut *= clamp((clips[i].z - length(here - clips[i].xy)) * clips[i].w * ratio + .5, 0., 1.);
    c *= shut;
  }
  color = c * look.x;
}
/** The sign on every veil: how strong it is here. It sleeps, and lifts its lid when a hand comes near. */
vec2 mark(vec2 p, float line) {
  float seen = smoothstep(38., 74., wide) * (1. - smoothstep(.1, .5, hold.w)); if (seen <= 0.) return vec2(0.);
  float big = .175; return eye((p + vec2(0., .030 * (1. - hold.z))) / big, hold.z * .92, clamp(hold.xy, -1., 1.) * 1.6, line, px / big) * seen;
}
/** The light that waits behind it. It has nothing of the cover. */
const vec3 WARM = vec3(1., .80, .58);
`;
