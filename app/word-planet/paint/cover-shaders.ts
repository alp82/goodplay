import { MIDDLE, SIDE, SMALL } from "./sheets.ts";

// What the graphics side does with covers. They lie in four textures of different sizes, and each is read from the best one that is here.

/** The half keeps a graphics card that divides a little short from ending up on the sheet before, where nothing lies. */
export const SHEET = "float sheetOf(float room, float each) { return floor((room + .5) / each); }";
export const PICK = `float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 cell(float k, float cols, vec2 one, vec2 u) { float row = floor((k + .5) / cols); return (vec2(k - row * cols, row) * one + .5 + u * (one - 1.)) / ${SIDE}.; }
vec3 pick(vec2 p, vec2 dx, vec2 dy) {
  vec2 u = clamp(p / vec2(1., 1.333333) + .5, 0., 1.);
  vec3 c = own.rgb;
  if (has.y < 1. && has.x > 0.) { vec2 one = vec2(${SMALL.wide - 1}., ${SMALL.tall - 1}.) / ${SIDE}.; c = mix(c, textureGrad(small, vec3(cell(cells.x, ${SMALL.cols}., vec2(${SMALL.wide}., ${SMALL.tall}.), u), layer.x), dx * one, dy * one).rgb, has.x); }
  if (has.y > 0. && has.z < 1.) { vec2 one = vec2(${MIDDLE.wide - 1}., ${MIDDLE.tall - 1}.) / ${SIDE}.; c = mix(c, textureGrad(middle, vec3(cell(cells.y, ${MIDDLE.cols}., vec2(${MIDDLE.wide}., ${MIDDLE.tall}.), u), layer.y), dx * one, dy * one).rgb, has.y); }
  if (has.z > 0. && has.w < 1.) c = mix(c, textureGrad(sharp, vec3(u, layer.z), dx, dy).rgb, has.z);
  if (has.w > 0.) c = mix(c, textureGrad(large, vec3(u, layer.w), dx, dy).rgb, has.w);
  return c;
}
float edge(vec2 p, float r) { vec2 q = abs(p) - vec2(.5, .666667) + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
`;

export const COVER_V = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 box;    // middle, width, turn
layout(location=2) in vec4 shine;  // alpha, light, glow, shadow
layout(location=3) in vec4 from;   // its room in the small sheets, in the middle ones, its layer in the sharp ones and in the large ones
layout(location=4) in vec4 here;   // how much of the small one, the middle one, the sharp one, the large one
layout(location=5) in vec4 tone;   // its own color, and how much air lies before it
layout(location=6) in float smear; // how far it moved, in its own widths
uniform vec2 size;
out vec2 at; flat out vec4 look; flat out float wide; flat out vec4 has; flat out vec4 own; flat out float moved; flat out vec2 cells; flat out vec4 layer;
${SHEET}
void main() {
  vec2 pad = vec2(.13 * shine.w + 1.5 / box.z) + vec2(smear * .5, 0.);
  vec2 p = corner * (vec2(.5, .666667) + pad);
  at = p; look = shine; wide = box.z; has = here; own = tone; moved = smear;
  float c = cos(box.w), s = sin(box.w);
  vec2 q = box.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c) * box.z;
  gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.);
  float smallSheet = sheetOf(from.x, ${SMALL.each}.), middleSheet = sheetOf(from.y, ${MIDDLE.each}.);
  layer = vec4(smallSheet, middleSheet, from.z, from.w);
  cells = vec2(from.x - smallSheet * ${SMALL.each}., from.y - middleSheet * ${MIDDLE.each}.);
}`;
export const COVER_F = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 at; flat in vec4 look; flat in float wide; flat in vec4 has; flat in vec4 own; flat in float moved; flat in vec2 cells; flat in vec4 layer;
uniform sampler2DArray small; uniform sampler2DArray middle; uniform sampler2DArray sharp; uniform sampler2DArray large;
uniform float ratio; uniform vec3 tint;
out vec4 color;
${PICK}void main() {
  float px = 1. / (wide * ratio), r = clamp(.03, 3. / wide, 11. / wide);
  vec2 dx = dFdx(at) / vec2(1., 1.333333), dy = dFdy(at) / vec2(1., 1.333333);
  float d = edge(at, r), inside, rim; vec3 c;
  if (moved * wide < .7) { c = pick(at, dx, dy); inside = clamp(.5 - d / px, 0., 1.); }
  else {
    float many = moved < .12 ? 5. : 9., start = hash(gl_FragCoord.xy); vec3 sum = vec3(0.); float all = 0.;
    vec2 span = vec2(max(length(dx), moved / many), 0.);
    for (float k = 0.; k < many; k += 1.) { vec2 p = at + vec2(((k + start) / many - .5) * moved, 0.); float on = clamp(.5 - edge(p, r) / px, 0., 1.); if (on > 0.) sum += pick(p, span, dy) * on; all += on; }
    c = sum / max(all, .001); inside = all / many;
  }
  rim = smoothstep(-2.2 / wide, 0., d) * inside / (1. + moved * 30.);
  c = mix(c, tint * .42 + dot(c, vec3(.3, .55, .15)) * tint * .7, own.w);
  // More light than there is by day lifts the middle and leaves white alone, so nothing washes out.
  float day = min(look.y, 1.16); c *= day; c += c * (1. - min(c, 1.)) * (look.y - day) * 2.;
  c += vec3(1.) * rim * (.13 * day + look.z * .75);
  vec2 qs = abs(at - vec2(0., .035)) - vec2(.47, .64) + .05; float ds = length(max(qs, 0.)) + min(max(qs.x, qs.y), 0.) - .05;
  float shade = look.w * .62 * pow(clamp(1. - ds / .12, 0., 1.), 2.2) * (1. - inside) / (1. + moved * 2.);
  color = vec4(c * inside, inside + shade * (1. - inside)) * look.x;
}`;

/** The same covers on a round world, seen from the front. They lie on a plane that goes on for ever and flows over its near side, so no place on it is narrower than another. */
export const BALL_V = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner; layout(location=1) in vec4 box; layout(location=2) in vec4 shine; layout(location=3) in vec4 from; layout(location=4) in vec4 here; layout(location=5) in vec4 tone; layout(location=6) in float smear;
uniform vec2 size; uniform vec3 ball;
out vec2 at; flat out vec4 look; flat out float wide; flat out vec4 has; flat out vec4 own; flat out float moved; flat out vec2 cells; flat out vec4 layer; out vec2 plane;
${SHEET}
void main() {
  vec2 pad = vec2(.13 * shine.w + 1.5 / box.z) + vec2(smear * .5, 0.);
  vec2 p = corner * (vec2(.5, .666667) + pad);
  at = p; look = shine; wide = box.z; has = here; own = tone; moved = smear;
  vec2 q = box.xy + p * box.z; plane = q / ball.z;
  float far = length(plane); vec2 s = ball.xy + (far > .0001 ? plane / far * sin(min(far, 1.5708)) : plane) * ball.z;
  gl_Position = vec4(s.x / size.x * 2. - 1., 1. - s.y / size.y * 2., 0., 1.);
  float smallSheet = sheetOf(from.x, ${SMALL.each}.), middleSheet = sheetOf(from.y, ${MIDDLE.each}.);
  layer = vec4(smallSheet, middleSheet, from.z, from.w);
  cells = vec2(from.x - smallSheet * ${SMALL.each}., from.y - middleSheet * ${MIDDLE.each}.);
}`;
export const BALL_F = COVER_F.replace("out vec4 color;", "in vec2 plane; uniform vec3 ball; uniform vec4 clips[8]; uniform float round; uniform vec2 size;\nout vec4 color;")
  .replace("float px = 1. / (wide * ratio), r = clamp(.03, 3. / wide, 11. / wide);", "float r = clamp(.03, 3. / wide, 11. / wide), px0 = edge(at, r), px = max(length(vec2(dFdx(px0), dFdy(px0))), .0005);")
  .replace(/color = vec4\((.*)\) \* look\.x;/, `float l = length(plane), shut = smoothstep(1.56, 1.4, l);
  vec3 up = vec3(l > .0001 ? plane / l * sin(min(l, 1.57)) : plane, cos(min(l, 1.57)));
  c *= mix(1., .5 + .66 * max(dot(up, normalize(vec3(-.42, -.62, .66))), 0.), round);
  vec2 here = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
  for (int i = 0; i < 8; i++) if (clips[i].w != 0.) shut *= clamp((clips[i].z - length(here - clips[i].xy)) * clips[i].w * ratio + .5, 0., 1.);
  color = vec4($1) * look.x * shut;`);
