// What the graphics side does with everything but covers.

/** Letters from their distances: sharp at every size, run together along their line when they move fast, and with a dark light behind them. */
export const WORD_V = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 place;  // middle, turn, size
layout(location=2) in vec4 what;   // letter, how loud, alpha, how far it moved
layout(location=3) in vec4 paint;  // color, halo
layout(location=4) in float line;  // only its outline
uniform vec2 size; uniform highp sampler2D table; uniform vec4 em; // em, pad, up, down
out vec2 at; flat out vec4 a; flat out vec4 b; flat out vec4 look; flat out vec4 ink; flat out vec2 more;
void main() {
  int k = int(what.x) * 2; a = texelFetch(table, ivec2(k % 1024, k / 1024), 0); b = texelFetch(table, ivec2((k + 1) % 1024, (k + 1) / 1024), 0);
  float wide = mix(b.z, a.z, what.y), pad = paint.w > 0. ? em.y : .07, smear = what.w / place.w;
  vec2 p = vec2(corner.x * (wide * .5 + pad + smear * .5), corner.y < 0. ? -em.z - pad : em.w + pad);
  at = p; look = vec4(what.y, what.z, smear, place.w); ink = paint; more = vec2(wide, line);
  p.y += .355; // The middle of its letters stands on the line.
  float c = cos(place.z), s = sin(place.z);
  vec2 q = place.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c) * place.w;
  gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.);
}`;
export const WORD_F = `#version 300 es
precision highp float;
in vec2 at; flat in vec4 a; flat in vec4 b; flat in vec4 look; flat in vec4 ink; flat in vec2 more;
uniform sampler2D letters; uniform sampler2D sums; uniform vec2 sheet; uniform vec4 em; uniform float ratio; uniform float halo;
out vec4 color;
vec2 spot(vec4 g, vec2 p) { float half1 = g.z * .5 + em.y - .02; return (g.xy + vec2(clamp(p.x * g.z / more.x, -half1, half1), p.y) * em.x) / sheet; }
vec2 both(vec2 p) { vec2 l = vec2(0.), q = vec2(0.); if (look.x > 0.) l = texture(letters, spot(a, p)).rg; if (look.x < 1.) q = texture(letters, spot(b, p)).rg; return mix(q, l, look.x); }
float run(vec4 g, vec2 p, float far) { return (texture(sums, spot(g, p + vec2(far * .5, 0.))).r - texture(sums, spot(g, p - vec2(far * .5, 0.))).r) / (far * g.z / more.x); }
void main() {
  float px = look.w * ratio, far = look.z, alpha = look.y; vec2 s = both(at);
  if (halo > .5) { float g = s.y; color = vec4(vec3(.035, .022, .055), 1.) * (g * g * ink.w * alpha / (1. + far * 6.)); return; }
  float d = (s.x - .5) * .16;
  if (more.y > 0.) d = min(d, more.y - d);
  // Small letters are a hair stronger, so that they stay clear on the night.
  float on = clamp((d + .006 * (1. - look.x)) * px / (1. + far * px * .5) + .5, 0., 1.);
  if (far > .03) { float l = look.x > 0. ? run(a, at, far) : 0., q = look.x < 1. ? run(b, at, far) : 0.; on = mix(on, mix(q, l, look.x), smoothstep(.03, .22, far)); }
  color = vec4(ink.rgb, 1.) * (on * alpha);
}`;

/** A soft or sharp plate, a line, a light. */
export const SHAPE_V = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner; layout(location=1) in vec4 box; layout(location=2) in vec4 how; layout(location=3) in vec4 paint; uniform vec2 size;
out vec2 at; flat out vec4 b; flat out vec4 h; flat out vec4 ink;
void main() {
  vec2 p = corner * (box.zw * .5 + how.z + 1.); at = p; b = box; h = how; ink = paint; float c = cos(how.x), s = sin(how.x);
  vec2 q = box.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c); gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.);
}`;
export const SHAPE_F = `#version 300 es
precision highp float; in vec2 at; flat in vec4 b; flat in vec4 h; flat in vec4 ink; uniform float ratio; out vec4 color;
void main() {
  vec2 q = abs(at) - b.zw * .5 + h.y; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - h.y;
  float on = h.z > 0. ? pow(clamp(.5 - d / (h.z * 2.), 0., 1.), 1.6) : clamp(.5 - d * ratio, 0., 1.);
  color = vec4(ink.rgb, 1.) * on * h.w * mix(1., ink.w, clamp(at.y / b.w + .5, 0., 1.));
}`;

/** The ground of a round world with the light around it, and what lies before its covers: the light at its edge and its night side. */
export const MOON_V = `#version 300 es
layout(location=0) in vec2 corner; uniform vec2 size; uniform vec4 moon; out vec2 at;
void main() { at = corner * (moon.z * 1.5 + 40.); vec2 q = moon.xy + at; gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.); }`;
export const MOON_F = `#version 300 es
precision highp float; in vec2 at; uniform vec4 moon; uniform vec3 tint; uniform float ratio; uniform vec2 how; out vec4 color;
void main() {
  float d = length(at), r = moon.z, on = clamp((r - d) * ratio + .5, 0., 1.); vec2 u = at / r;
  float z = sqrt(max(0., 1. - dot(u, u))), day = max(dot(vec3(u, z), normalize(vec3(-.42, -.62, .66))), 0.);
  if (how.x < .5) {
    float out1 = max(d - r, 0.) / r;
    vec3 c = vec3(.062, .046, .085) + tint * (.07 + .17 * day);
    color = (vec4(c, 1.) * on + vec4(tint * (.36 + .3 * how.y) * exp(-out1 * 9.) * (.55 + .45 * dot(normalize(at + .001), vec2(-.4, -.9))) , .25 * exp(-out1 * 14.)) * (1. - on)) * moon.w;
  } else if (how.x > 1.5) {
    color = vec4(mix(tint, vec3(1.), .7), 1.) * smoothstep(1.9, .5, abs(d - r + .8)) * moon.w;
  } else {
    float edge1 = pow(min(d / r, 1.), 14.);
    float line = smoothstep(1.7, .4, abs(d - r + .8));
    color = (vec4(tint * edge1 * (.25 + .5 * day), .42 * (1. - smoothstep(0., .55, day)) + .1 * edge1) * on + vec4(mix(tint, vec3(1.), .55), 1.) * line * (.5 + .5 * day + .4 * how.y)) * moon.w;
  }
}`;

export const FLAT = `#version 300 es
layout(location=0) in vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }`;
/** The night with its stars, lights that take their color from the covers, and the air above a world. */
export const AIR = `#version 300 es
precision highp float; uniform vec2 size; uniform vec4 lights[3]; uniform vec3 tints[3]; uniform vec4 ground; uniform vec3 tint; uniform float ratio; uniform float stars; uniform float turn; out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float star(vec2 p) { vec2 i = floor(p), f = fract(p) - .5; float r = hash(i); return r > .955 ? smoothstep(.075, 0., length(f + (r - .977) * 14.)) * (r - .95) * 16. : 0.; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio; vec3 c = vec3(.0902, .0667, .1216);
  for (int i = 0; i < 3; i++) { vec2 d = (p - lights[i].xy) / lights[i].zw; c += tints[i] * exp(-dot(d, d) * 2.2); }
  if (stars > 0.) { vec2 q = p - size * vec2(.5, .55); float a = turn * .35; q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); c += vec3(.8, .74, .95) * star(q * .034) * stars * .8; }
  float up = max(length(p - ground.xy) - ground.z, 0.);
  c += tint * ground.w * (.5 * exp(-up / 46.) + .3 * exp(-up / 200.));
  color = vec4(c + (hash(gl_FragCoord.xy) - .5) / 160., 1.);
}`;
/** A world from the side, with its wheels: bands with fine marks, and light where a pointer lies on one. */
export const WORLD = `#version 300 es
precision highp float; uniform vec2 size; uniform float ratio; uniform vec3 disc; uniform vec3 tint; uniform vec4 look; uniform vec4 bands[4]; uniform vec4 marks[4]; uniform vec2 lit[4]; uniform vec3 colors[4]; uniform vec3 pointer; uniform vec4 hub; uniform vec4 wedges[8]; uniform float soil; uniform vec4 lanes[4]; out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio; vec2 v = p - disc.xy; float d = length(v), down = disc.z - d, px = 1. / ratio;
  float inside = clamp(down / px + .5, 0., 1.); if (inside <= 0.) discard;
  float angle = atan(v.x, -v.y); vec3 night = vec3(.0902, .0667, .1216);
  vec3 c = night * .52 + tint * (.24 * exp(-down / (look.y * 80.)) + .05 * exp(-down / (look.y * 420.)));
  // Whose ground it is: each area has a little of its own color.
  vec3 own = tint;
  if (soil > 0.) { float least = 99.; for (int i = 0; i < 8; i++) { float past = angle - wedges[i].x; if (past >= 0. && past < least) { least = past; own = wedges[i].yzw; } } c += own * soil * (.10 * exp(-down / (look.y * 260.)) + .035); c = mix(c, night * .5, soil * .35 * exp(-least * least * d * d / 9.)); }
  // The lane that somebody means has more of it, from the middle out to the edge.
  for (int i = 0; i < 4; i++) {
    if (lanes[i].z <= 0.) continue;
    float past = mod(angle - lanes[i].x, 6.2831853);
    float within = smoothstep(0., 2., past * d) * smoothstep(0., 2., (lanes[i].y - past) * d) * smoothstep(.12, .6, d / disc.z);
    c += mix(own, vec3(1.), .25) * lanes[i].z * within * (.11 * exp(-down / (look.y * 320.)) + .05);
  }
  for (int i = 0; i < 4; i++) {
    if (bands[i].w <= 0.) continue;
    float from = bands[i].x, to = bands[i].y, on = bands[i].w, middle = disc.z - (from + to) * .5;
    float within = smoothstep(from - px, from + px, down) * smoothstep(to + px, to - px, down);
    float along = angle * middle, near = exp(-dot(p - pointer.xy, p - pointer.xy) / 26000.) * lit[i].x;
    float curve = (down - from) / (to - from);
    // A band is slightly round, as a turned piece of metal is.
    c += within * on * (vec3(.030, .027, .040) * (1. - curve) + tint * .045 * (1. - curve) + colors[i] * (near * .20 + lit[i].x * .045));
    float edge = down - from; c += on * vec3(.75, .7, .9) * exp(-edge * edge / 1.1) * (.17 + near * .5 + lit[i].x * .1); float foot = down - to; c *= 1. - .5 * on * exp(-foot * foot / 5.);
    // Its marks.
    float step1 = marks[i].x, at = (along - marks[i].y) / step1, m = abs(fract(at + .5) - .5) * step1, five = mod(floor(at + .5), 5.) < .5 ? 1. : 0.;
    float high = marks[i].z * (.62 + .38 * five);
    float mark = smoothstep(1.15, .35, m) * smoothstep(high + 1., high, down - from - 2.) * within / (1. + 5. * lit[i].y * lit[i].y); c += on * mark * (.13 + .14 * five + near * .55 + lit[i].x * .1) * mix(vec3(1.), colors[i], .35);
    // The part that is at the top now.
    float a0 = bands[i].z, a1 = marks[i].w; float part = smoothstep(a0 - 1., a0 + 1., along) * smoothstep(a1 + 1., a1 - 1., along) * step(a0, a1); c += on * part * within * colors[i] * (.10 * (1. - curve) + .03);
    c += on * part * colors[i] * .75 * smoothstep(1.9, .7, abs(down - from - 1.));
  }
  // The middle, where the name of a world stands.
  float deep = down - hub.x; if (hub.w > 0. && deep > 0.) { c = mix(c, night * .42 + hub.yzw * 0. + tint * .16 * exp(-deep / 120.), smoothstep(0., 2., deep)); c += tint * .55 * exp(-deep * deep / 2.); }
  c += tint * look.z * .85 * exp(-down / 5.) + (tint * .5 + .5) * smoothstep(2.1, .5, abs(down - 1.)) * look.x;
  c += (hash(gl_FragCoord.xy) - .5) / 160.;
  color = vec4(c, 1.) * inside * look.w;
}`;
