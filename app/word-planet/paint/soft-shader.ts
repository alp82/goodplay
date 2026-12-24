import { MIDDLE, SIDE, SMALL } from "./sheets.ts";

/** So many columns and rows of covers a soft world can show, so many worlds can be on one picture, and so many of them can touch. */
export const [COLS, ROWS, SLOTS, MOST] = [24, 7, 8, 5];

export const SOFT_V = `#version 300 es
uniform vec2 size; uniform vec4 box; out vec2 at;
void main() { vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; at = box.xy + corner * box.zw; gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0., 1.); }`;

/** What lies at a place on the ground of a world: the color of a cover, and whether there is one. The pictures are in the same four textures as those of all other covers. */
const COVER = `vec2 cell(float k, float cols, vec2 one, vec2 u) { float row = floor((k + .5) / cols); return (vec2(k - row * cols, row) * one + .5 + u * (one - 1.)) / ${SIDE}.; }
vec3 sheet(sampler2DArray from, float room, vec4 how, vec2 one, vec2 u, vec2 dx, vec2 dy) {
  float layer = floor((room + .5) / how.y); vec2 s = (one - 1.) / ${SIDE}.;
  return textureGrad(from, vec3(cell(room - layer * how.y, how.x, one, u), layer), dx * s, dy * s).rgb;
}
float edge(vec2 p, float r) { vec2 q = abs(p) - vec2(.5, .666667) + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
// A flock that lies on a cover, as small as it is seen here, with a closed eye in it.
vec3 shroud(vec2 p, float own) {
  float seed = fract(own * .61803), a = sin(p.x * 5. + p.y * 3. + seed * 40. + time * .7), b = sin(p.y * 6. - p.x * 4. + seed * 23. - time * .5);
  vec2 shut = p / .16; float lash = smoothstep(.3, .1, abs(shut.y - .34 * (1. - shut.x * shut.x))) * step(abs(shut.x), 1.);
  return mix(mix(vec3(.035, .02, .075), vec3(.10, .36, .42), smoothstep(-.1, .9, a * .6 + b * .5) * (.65 + .35 * sin(p.x * 47. + a * 4.) * sin(p.y * 29. + b * 5.))), vec3(.78, .6, .3), lash * .8);
}
vec4 cover(int slot, vec2 plane, vec2 px, vec2 py) {
  vec4 g = grid[slot]; float w = more[slot].x;
  vec2 k = vec2(plane.x / g.y + g.x, plane.y / g.z + more[slot].y); vec2 own = floor(k + .5);
  int col = int(own.x - g.w), row = int(own.y) + 3;
  if (col < 0 || col >= ${COLS} || row < 0 || row >= ${ROWS}) return vec4(0.);
  ivec2 spot = ivec2(col * 3, slot * ${ROWS} + row);
  vec4 tone = texelFetch(table, spot + ivec2(2, 0), 0);
  if (tone.w <= 0.) return vec4(0.);
  vec2 p = (k - own) * g.yz / w; vec2 dx = px / w / vec2(1., 1.333333), dy = py / w / vec2(1., 1.333333);
  float one = max(length(px), length(py)) / w, r = clamp(.03, 3. / w, 11. / w), d = edge(p, r), inside = clamp(.5 - d / one, 0., 1.);
  if (inside <= 0.) return vec4(0.);
  vec4 from = texelFetch(table, spot, 0), has = texelFetch(table, spot + ivec2(1, 0), 0);
  vec2 u = clamp(p / vec2(1., 1.333333) + .5, 0., 1.); vec3 c = tone.rgb;
  if (has.x < 0.) c = shroud(p, from.x);
  if (has.y < 1. && has.x > 0.) c = mix(c, sheet(small, from.x, vec4(${SMALL.cols}., ${SMALL.each}., 0., 0.), vec2(${SMALL.wide}., ${SMALL.tall}.), u, dx, dy), has.x);
  if (has.y > 0. && has.z < 1.) c = mix(c, sheet(middle, from.y, vec4(${MIDDLE.cols}., ${MIDDLE.each}., 0., 0.), vec2(${MIDDLE.wide}., ${MIDDLE.tall}.), u, dx, dy), has.y);
  if (has.z > 0. && has.w < 1.) c = mix(c, textureGrad(sharp, vec3(u, from.z), dx, dy).rgb, has.z);
  if (has.w > 0.) c = mix(c, textureGrad(large, vec3(u, from.w), dx, dy).rgb, has.w);
  c += smoothstep(-2.2 / w, 0., d) * .13;
  return vec4(c * inside, inside) * tone.w;
}`;

/** The world that several share, in the skin that they have together. */
const SHARED = `
  if (core.z > 1. && cd < 2.) {
    float inside = clamp(.5 - cd * ratio, 0., 1.) * coreHow.y, ct = clamp(cl / core.z, 0., 1.); vec2 cu = cv / core.z;
    float cz = sqrt(max(0., 1. - dot(cu, cu))), light = max(dot(vec3(cu, cz), SUN), 0.);
    vec2 plane = cv / max(cl, .001) * asin(min(ct, .9999)) * core.z + coreWarp.zw * (1. - ct * ct);
    vec2 px = dFdx(plane), py = dFdy(plane); float most = 2.5 / max(cz, .12) / ratio; px = clamp(px, -most, most); py = clamp(py, -most, most);
    vec3 body = vec3(.062, .046, .085) + T * (.10 + .22 * light);
    if (coreHow.x >= 0.) { vec4 g = cover(int(coreHow.x), plane, px, py); body = mix(body, g.rgb / max(g.a, .001) * (.56 + .66 * light), g.a); }
    float edge1 = pow(ct, 14.), night = .34 * (1. - smoothstep(0., .5, light)) + .1 * edge1;
    body = body * (1. - night) + T * edge1 * (.3 + .6 * light);
    float ring = exp(-pow((cd + 1.2) / 1.3, 2.)) + .4 * exp(cd / (.05 * core.z));
    body += mix(T * 1.15, vec3(1.), .4) * ring * (.35 + .8 * coreHow.z) ;
    body += (T * .55 + .45) * (coreHow.w * (.25 + .75 * ct * ct) * .85 + crest * .5);
    c = c * (1. - inside) + vec4(body, 1.) * inside;
  }`;

export const SOFT_F = `#version 300 es
precision highp float; precision highp sampler2DArray; precision highp sampler2D;
in vec2 at; out vec4 color;
uniform float ratio; uniform float time; uniform float whole;
uniform int many; uniform vec4 ball[${MOST}]; uniform vec4 tint[${MOST}]; uniform vec4 warp[${MOST}]; uniform vec4 how[${MOST}]; uniform vec4 pull[${MOST}]; uniform float link[${MOST * MOST}];
uniform vec4 grid[${SLOTS}]; // columns rolled, across, down, first column
uniform vec2 more[${SLOTS}]; // width of a cover, by how much its rows are moved
uniform vec4 core; uniform vec4 coreWarp; uniform vec4 coreHow; // covers, alpha, seam, flare
uniform vec4 ripple[2]; uniform vec2 rippleLong;
uniform sampler2D table; uniform sampler2DArray small; uniform sampler2DArray middle; uniform sampler2DArray sharp; uniform sampler2DArray large;
const vec3 SUN = vec3(-.4892, -.7222, .4889);
${COVER}
vec2 bent(vec2 v, vec2 q) { return v - vec2(q.x * v.x + q.y * v.y, q.y * v.x - q.x * v.y); }
void main() {
  vec2 p = at; float crest = 0.;
  for (int i = 0; i < 2; i++) {
    if (ripple[i].w <= 0.) continue;
    vec2 v = p - ripple[i].xy; float l = length(v) + .001, x = (l - ripple[i].z) / rippleLong[i], b = ripple[i].w * exp(-x * x * .5);
    p -= v / l * b * rippleLong[i] * .42 * cos(x * 3.); crest += b * max(cos(x * 3. + .9), 0.);
  }
  // How deep this place lies in each of them, and in all together.
  float d[${MOST}], l[${MOST}]; vec2 v[${MOST}]; float least = 1e9, next = 1e9; int own = 0;
  for (int i = 0; i < many; i++) {
    v[i] = bent(p - ball[i].xy, warp[i].xy); l[i] = length(v[i]); d[i] = l[i] - ball[i].z;
    float tip = length(pull[i].zw); if (tip > .5) { float c = dot(v[i], pull[i].zw) / (tip * max(l[i], .001)); d[i] -= tip * exp(-(1. - c) * 7.) * smoothstep(.1, 1., l[i] / ball[i].z); }
    if (d[i] < least) { next = least; least = d[i]; own = i; } else if (d[i] < next) next = d[i];
  }
  float D = least, tied = 0., apart = 0.;
  for (int i = 1; i < many; i++) for (int j = 0; j < i; j++) {
    float k = link[i * ${MOST} + j]; if (k < .5) continue;
    float h = max(k - abs(d[i] - d[j]), 0.) / k, over = clamp((min(d[i], d[j]) - least) / k, 0., 1.);
    D -= h * h * k * .25 * (1. - over * over * (3. - 2. * over)); float now = h * (1. - over) * min(1., k / (.45 * ball[own].z)); if (now > tied) { tied = now; apart = length(ball[i].xy - ball[j].xy) / ball[own].z; }
  }
  float r = ball[own].z; tied *= .3 + .7 * smoothstep(.25, .9, apart);
  vec2 cv = bent(p - core.xy, coreWarp.xy); float cl = length(cv), cd = core.z > 1. ? cl - core.z : 1e6;
  if (core.z > 1.) { float k = .3 * core.z, h = max(k - abs(cd - D), 0.) / k; D = min(D, cd) - h * h * k * .25; }
  if (D > r * .62) discard;
  // The colors flow into each other, and so does the light.
  vec3 T = vec3(0.); vec2 u = vec2(0.); float sum = 0., sumU = 0., hover = 0., drawn = 0., alpha = 0.;
  for (int i = 0; i < many; i++) {
    float a = exp(-(d[i] - least) / (.17 * r)), b = exp(-(d[i] - least) / (.08 * r)); vec2 dir = v[i] / max(l[i], .001);
    T += tint[i].rgb * a; hover += tint[i].w * a; alpha += ball[i].w * a; sum += a;
    u += dir * l[i] / max(l[i] - D, .001) * b; sumU += b;
    drawn += a * pow(max(dot(dir, pull[i].xy), 0.), 3.) ;
  }
  T /= sum; hover /= sum; alpha /= sum; u /= sumU; drawn /= sum;
  float on = clamp(.5 - D * ratio, 0., 1.), t = clamp(l[own] / max(l[own] - D, .001), 0., 1.);
  float z = sqrt(max(0., 1. - dot(u, u))), day = max(dot(vec3(u, z), SUN), 0.);
  // Its ground and the light around it.
  float out1 = max(D, 0.) / r; vec2 up = normalize(u + .001);
  vec4 sky = vec4(T * (.36 + .3 * hover + 1.1 * drawn + .35 * coreHow.w) * exp(-out1 * 9.) * (.55 + .45 * dot(up, vec2(-.4, -.9)) + .8 * drawn), .25 * exp(-out1 * 14.));
  vec4 c = sky * (1. - on);
  if (on > 0.) {
    vec3 body = vec3(.062, .046, .085) + T * (.07 + .17 * day);
    vec2 dir = v[own] / max(l[own], .001); vec2 plane = dir * asin(min(t, .9999)) * r;
    // Its covers stay a little behind, most of all in the middle.
    plane += warp[own].zw * (1. - t * t);
    vec2 px = dFdx(plane), py = dFdy(plane); float most = 2.5 / max(z, .12) / ratio; px = clamp(px, -most, most); py = clamp(py, -most, most);
    // Where two flow together there is only light.
    float wave = sin(dot(p, vec2(.031, .047)) + time * 1.7) + sin(dot(p, vec2(-.043, .026)) - time * 1.3 + 1.7 * sin(p.y * .021 + time));
    float off = abs(next - least + wave * .028 * r), seam = tied * exp(-off / (.085 * r)), clear = 1. - smoothstep(.10, .7, tied * exp(-off / (.13 * r)));
    if (how[own].x >= 0. && clear > 0.) {
      vec4 g = cover(int(how[own].x), plane, px, py);
      vec3 q = g.rgb / max(g.a, .001); float grey = dot(q, vec3(.3, .55, .15)); q = mix(mix(vec3(grey), T * (grey * 1.5 + .08), .6), q, how[own].z);
      q *= (.5 + .66 * mix(day, .75, how[own].w * .7)) * how[own].y;
      body = mix(body, q, g.a * clear);
    }
    float flow = .5 + .5 * sin(off / r * 34. + wave * 1.6 - time * 6.);
    body += (T * 1.15 * seam + vec3(.75, .72, .8) * pow(seam, 5.)) * (.7 + .3 * flow) * (1. - .55 * coreHow.y * step(1., core.z));
    // What lies before the covers: the light at its edge and its night side.
    float edge1 = pow(t, 14.), line = smoothstep(1.7, .4, abs(D + .8));
    float night = .42 * (1. - how[own].w) * (1. - smoothstep(0., .55, day)) + .1 * edge1;
    body = body * (1. - night) + T * edge1 * (.25 + .5 * day + 1.3 * drawn);
    body += mix(T, vec3(1.), .55) * line * (.5 + .5 * day + .4 * hover + drawn);
    body += (T * .8 + .2) * crest * .55;
    // The world that they share lies on them: its shadow and its light.
    if (core.z > 1.) { float q = max(cd, 0.) / r; body *= 1. - .62 * coreHow.y * exp(-q * 5.); body += (T * .9 + .1) * coreHow.y * (.5 * coreHow.z + coreHow.w) * exp(-q * 13.); }
    c += vec4(body, 1.) * on;
  }${SHARED}
  color = c * alpha * whole;
}`;
