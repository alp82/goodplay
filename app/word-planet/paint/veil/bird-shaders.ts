import { HEAD_F, HEAD_V } from "./shaders.ts";

// Starlings: thousands of them hold the shape of a cover, and fly off as a flock.
// At rest nobody moves: a few flocks are painted small onto sheets (`SHEET_*`), and every cover shows a piece of one (`PLATE_*`) with its own light. Only birds near a hand, and those that leave or return, are real (`BIRDS_*`). They stand where the painted ones stood, so nobody sees them change places.

/** How many birds a flock has on small, middle and large covers, how many hold the lid of its eye, and how many different flocks are painted of each. */
export const FLOCKS = { sizes: [700, 2300, 5600], perch: 190, kinds: 4, wide: 512, tall: 672 } as const;
/** How far the sheet with the lid reaches. */
const EYE_REACH = "vec2(.24, .15)";
const BIRDS = `
const ivec3 SIZES = ivec3(${FLOCKS.sizes.join()}); const vec2 REACH = vec2(.54, .72);
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
/** When a place lets go. */
float leaves(vec2 p, vec2 t, float rough, float asOne) { return (length(p - t) * .32 + rough * .06) * mix(1., .55, asOne); }
/** What a cover's own number says: its flock, whether it hangs mirrored, whether it leaves with all others, and whether a hand is near. */
void told(float n, out float seed, out float kind, out float flip, out float asOne, out float held) { held = step(4., n); n -= held * 4.; asOne = step(2., n); n -= asOne * 2.; seed = n; float v = floor(n * 8.); kind = mod(v, 4.); flip = v < 4. ? 1. : -1.; }
/** The sheen of a starling: petrol, violet, a little green, and pale tips here and there. x where in the light, y its own hue (above .88 it is a pale one), z how bright. */
vec3 plumage(float light, float hue, float bright) {
  float lean = .5 + .5 * sin(light), shine = pow(lean, 2.9), turn = lean * .92 + (min(hue, .84) - .42) * 1.1, pale = smoothstep(.86, .97, hue);
  vec3 sheen = mix(mix(vec3(.085, .055, .24), vec3(.36, .16, .66), smoothstep(.05, .45, turn)), mix(vec3(.10, .50, .66), vec3(.38, .72, .72), smoothstep(.75, 1.1, turn)), smoothstep(.38, .80, turn));
  return sheen * (.40 + .72 * shine) * bright + vec3(.85, .80, .72) * pale * (.25 + .55 * shine) * min(bright, 1.2);
}
/** Where the light stands over a place of the wall. */
float daylight(vec2 at, vec2 p, float tall, float T) { return (at.x * 3.6 - at.y * 2.2) / tall + p.x * 1.2 - p.y * .8 - T * .50; }
`;
/** One bird as it sits. The same for the painted and the real ones. */
const SEAT = `
struct Seat { vec2 at; float turn; float big; float light; float hue; float bright; float k; };
vec4 air(vec2 p) { return textureLod(noise, p / 8., 0.); }
/** Its place without the wind, and its number. The factors scatter the first birds evenly over the whole cover, so that a thinner flock has no empty rows. */
vec3 home(int id, int many) {
  int cell = int((uint(id) * (many == SIZES.x ? 29u : many == SIZES.y ? 431u : 3061u)) % uint(many)); float n = float(many), i = float(cell), cols = ceil(sqrt(n * .75)), rows = ceil(n / cols), row = floor(i / cols), k = hash(i + 1.7), k2 = hash(i * 1.31 + 7.1);
  vec2 home = vec2((mod(i, cols) + .25 + .5 * mod(row, 2.) + (k - .5) * .75) / cols - .5, ((row + .5 + (k2 - .5) * .75) / rows - .5) * 1.333333);
  return vec3(clamp(home, vec2(-.492, -.658), vec2(.492, .658)), i);
}
Seat seat(vec3 place, int many, float kind, float T) {
  Seat o; vec2 home = place.xy; float n = float(many), cols = ceil(sqrt(n * .75)), k = hash(place.z + 1.7), k2 = hash(place.z * 1.31 + 7.1), s = kind * 5.3 + n * .001;
  vec4 w1 = air(home * 1.5 + s + vec2(T * .11, T * .05)), w2 = air(home * 3.1 - s - vec2(T * .10, -T * .13)); vec2 slope = w1.yz + w2.yz * .7;
  // They circle around the eye, along the edges further out, and the wind goes through them.
  vec2 c = home + vec2(0., .02), far = abs(c) / vec2(.5, .6667), up = sign(c) * pow(far, vec2(1.6)) / vec2(.5, .6667); float r = length(c * vec2(1., 1.25));
  o.turn = atan(up.x, -up.y) + (w1.x * 1.25 + w2.x * .55) * smoothstep(.10, .34, r) + .16 * (k - .5);
  o.at = home + vec2(w1.x, w2.x) * .010; o.big = (1.18 + .35 * k) / cols; o.k = k;
  o.light = dot(slope, vec2(.9, -.7)) * .30 + w1.w * .62;
  o.hue = k2 > .968 ? 1. : clamp(.42 + (w2.w * .30 + .22 * (k - .5)) / 1.1, 0., .82);
  // It is darker right behind the eye, brightest in a ring around it, and falls off to the corners.
  float ring = r - .33; o.bright = (.55 + .75 * k) * mix(.34, 1., smoothstep(.15, .28, r)) * (.74 + .52 * exp(-ring * ring * 34.)) * (1. - .35 * smoothstep(.8, 1.35, length(far)));
  return o;
}
/** Some sit on the lines of the eye, one behind the other, and move with its lid. */
Seat perch(int id, float lid, float T) {
  Seat o; float n = float(id), j = (n + .5) / ${FLOCKS.perch}., k = hash(n + 1.7), k2 = hash(n * 1.31 + 7.1), kk = lid * .92, low = mix(.34, .5, kk), high = mix(.34, -.52, kk), x, y;
  if (j < .72) { float half1 = j < .36 ? j / .36 : (j - .36) / .36, bow = j < .36 ? low : high; x = half1 * 2. - 1.; y = bow * (1. - x * x); o.turn = atan(-2. * bow * x, 1.); }
  else { float l = (j - .72) / .28 * 5., i = floor(l) - 2., f = fract(l) * (1. - smoothstep(.1, .5, kk)); vec2 way1 = normalize(vec2(i * .34, 1.)) * .40; x = i * .36; y = high * (1. - x * x); x += way1.x * f; y += way1.y * f; o.turn = atan(way1.y, way1.x); }
  o.at = vec2(x, y) * .175 - vec2(0., .030 * (1. - lid)) + (vec2(k, k2) - .5) * .009; o.turn += .25 * sin(T * 1.3 + k * 6.); o.big = .021; o.light = 0.; o.hue = 0.; o.bright = 1.; o.k = k; return o;
}
`;
/** A bird is one point, and its two wings that lie back are cut out of it. `inverse1` leads from the place in the point to the place in the bird. */
const WINGS = `
float bird(vec2 w, out float shade) {
  float soft1 = max(fwidth(w.y), .02), y = abs(w.y), back = -.55 + 1.15 * y, front = .95 - 1.15 * y * y - .55 * y; shade = .82 + .30 * w.x;
  return smoothstep(-soft1, soft1, w.x - back + .35) * smoothstep(-soft1, soft1, front - w.x) * smoothstep(1. + soft1, 1. - soft1, y);
}`;
const SPAN = `
flat out vec4 inverse1; flat out float point1;
/** Long and across, in dots of the picture. */
void span(vec2 a, vec2 b) {
  float d = a.x * b.y - a.y * b.x; d = abs(d) < .0004 ? .0004 : d; inverse1 = vec4(b.y, -a.y, -b.x, a.x) / d;
  point1 = min(1.94 * max(abs(a.x) + .8 * abs(b.x), abs(a.y) + .8 * abs(b.y)) + 1.5, 220.); gl_PointSize = point1;
}`;
/** Painted flocks: red how the light meets a bird, green its hue, blue how bright it is, all times how much of the dot it covers. With `eyes` the lid instead. */
export const SHEET_V = `#version 300 es
precision highp float; precision highp int; uniform sampler2D noise; uniform float T; uniform float kind; uniform int many; uniform vec2 wide; uniform bool eyes; flat out vec3 paint;
${BIRDS}${SEAT}${SPAN}
void main() {
  Seat o; if (eyes) o = perch(gl_VertexID, 0., T); else o = seat(home(gl_VertexID, many), many, kind, T); vec2 reach = eyes ? ${EYE_REACH} : REACH; float dots = wide.x / (reach.x * 2.), c = cos(o.turn), s = sin(o.turn);
  paint = vec3(clamp(o.light / 4. + .5, 0., 1.), o.hue, o.bright / 2.2); vec2 at = eyes ? o.at + vec2(0., .030) : o.at;
  span(vec2(c, s) * o.big * .86 * dots, vec2(-s, c) * o.big * .46 * dots); gl_Position = vec4(at / reach, 0., 1.);
}`;
export const SHEET_F = `#version 300 es
precision highp float; flat in vec4 inverse1; flat in float point1; flat in vec3 paint; out vec4 color;
${WINGS}
void main() {
  vec2 d = (gl_PointCoord - .5) * vec2(point1, -point1), w = vec2(dot(inverse1.xz, d), dot(inverse1.yw, d)); float shade, on = bird(w, shade);
  color = vec4(paint.xy, min(paint.z * shade, 1.), 1.) * on;
}`;

/** The cover under its birds. Its net only bends with its world. */
export const PLATE_V = `${HEAD_V}
void main() { ready(); at = corner * (vec2(.5, .666667) + max(vec2(.045) + 1.5 / box.z, vec2(.13 * shine.w))); put(at); }`;
export const PLATE_F = `${HEAD_F}${BIRDS}
uniform sampler2DArray flocks; uniform sampler2D lids;
void main() {
  px = max(length(vec2(dFdx(at.x), dFdy(at.x))), .0002); vec2 dx = dFdx(at), dy = dFdy(at), p = at, t = st.zw, m = hold.xy; float e = clamp(st.x, 0., 1.), n = hold.z, seed = st.y;
  float kind, flip, asOne, held; told(st.y, seed, kind, flip, asOne, held);
  float sees = wide * ratio, d = edge(p, .03), inside = clamp(.5 - d / px, 0., 1.), rough = e > 0. ? nz(p + seed * 17., 3.).x + .6 * nz(p + seed * 29., 8.).x : 0., at1 = leaves(p, t, rough, asOne);
  float gone = e > 0. ? smoothstep(at1 + .015, at1 + .11, e) : 0.; if (calm > .5) gone = e;
  // Where all have left there is only the cover.
  if (e > at1 + .32 && calm < .5) { done(over(cover(p, dx, dy), vec4(0., 0., 0., shade(p)))); return; }
  vec2 v = p - m; float dm = length(v);
  // The night behind them.
  float a = textureLod(noise, (p + seed * 53. + vec2(T * .02, 0.)) * .2, 0.).x; vec3 c = mix(vec3(.040, .035, .085), vec3(.085, .070, .165), .5 + .5 * a);
  if (n > 0.) c += WARM * n * (.95 * exp(-dm * dm * 22.) + .10 * exp(-dm * dm * 5.)) * (1. - smoothstep(0., .2, e));
  if (e > 0. && calm < .5) c = mix(c, vec3(.30, .26, .62), .8 * smoothstep(at1 - .16, at1, e));
  // The painted ones, as long as the real ones haven't taken their place.
  float rest = calm > .5 ? 1. : (1. - (e > 0. ? smoothstep(at1 + .012, at1 + .030, e) : 0.)) * (1. - held * smoothstep(.43, .41, dm));
  float two = smoothstep(95., 125., sees), three = smoothstep(175., 215., sees); vec2 uv = .5 + p * vec2(flip, 1.) / REACH * .5; vec2 gx = dx * vec2(flip, 1.) / REACH * .5, gy = dy * vec2(flip, 1.) / REACH * .5;
  vec4 f = rest <= 0. ? vec4(0.) : textureGrad(flocks, vec3(uv, (three > 0. ? 8. : two > 0. ? 4. : 0.) + kind), gx, gy), f2 = f; float mix1 = three > 0. ? three : two;
  if (mix1 > 0. && mix1 < 1. && rest > 0.) f = mix(textureGrad(flocks, vec3(uv, (three > 0. ? 4. : 0.) + kind), gx, gy), f2, mix1);
  vec4 birds = vec4(0.); if (f.a > .004) { vec3 own = f.rgb / f.a; birds = vec4(plumage((own.r - .5) * 4. + daylight(spot, p, size.y, T), own.g, own.b * 2.2), 1.) * f.a * rest; }
  // The lid: of birds where there is room for them, and a larger one drawn with a line where the cover is small.
  float fine = smoothstep(78., 104., wide), lidded = 1. - (e > 0. ? smoothstep(.0, .06, e - leaves(vec2(0.), t, 0., asOne)) : 0.);
  if (fine > 0.) { vec2 at2 = .5 + (p + vec2(0., .030)) / ${EYE_REACH} * .5; vec2 l = texture(lids, at2).ba * (held > .5 && calm < .5 ? 0. : 1.); if (at2 == clamp(at2, 0., 1.)) birds = birds * (1. - l.y * fine * rest) + vec4(vec3(1., .82, .56) * l.x * 2.2, l.y) * fine * rest; }
  if (fine < 1. && wide > 13.) { float big = mix(.34, .21, smoothstep(30., 90., wide)); vec2 lid = eye((p + vec2(0., .02)) / big, n * .92, clamp(m, -1., 1.) * 1.6, mix(.15, .085, smoothstep(24., 80., wide)), px / big) * (1. - fine) * smoothstep(13., 20., wide) * lidded; float on = max(lid.x, lid.y); birds = birds * (1. - on) + vec4(vec3(1., .82, .56) * on, on); }
  else if (n > 0. && fine > 0.) { vec2 lid = mark(p, .07); c += WARM * lid.y * (1. - smoothstep(0., .1, e)); }
  // Some reach over the edge.
  vec4 veil = (birds + vec4(c, 1.) * inside * (1. - birds.a)) * vec4(vec3(look.y), 1.) * (calm > .5 ? 1. - e : 1. - gone), under = gone > 0. ? cover(p, dx, dy) : vec4(0.);
  if (e > 0. && calm < .5) under.rgb *= 1. - .45 * (1. - smoothstep(at1 + .05, at1 + .30, e));
  done(over(over(veil, under), vec4(0., 0., 0., shade(p))));
}`;
/** A bird carries only what it needs itself. */
const LIGHT_V = HEAD_V.replace(/out vec2 at;.*\n/, "vec2 at; out vec2 plane; vec4 look; float wide; vec4 has; vec4 own; vec2 cells; vec4 layer; vec4 st; vec4 hold; vec2 spot;\n");
export const BIRDS_V = `${LIGHT_V}${BIRDS}${SEAT}${SPAN}
uniform bool eyes; uniform float share; uniform float crowd; uniform vec2 flock; flat out vec4 feather; flat out float free;
vec2 seen(vec2 p) { vec2 q = box.xy + rot(p, box.w) * box.z; if (ball.z > 0.) { q /= ball.z; float far = length(q); q = ball.xy + (far > .0001 ? q / far * sin(min(far, 1.5708)) : q) * ball.z; } return q; }
/** One cover's flock: together they turn as one, and each a little for itself. In widths of the cover. */
vec2 fly(vec2 home, float u, float k, vec2 t, float s) {
  vec2 away = normalize(home - t + vec2(.001, .002)); vec4 a = air(home * 1.3 + s + vec2(u * 1.5, -u * .8)), b = air(home * 1.1 - s + 4.4 + vec2(-u * .7, u * 1.3));
  return vec2(a.x, b.x) * 1.15 * u + rot(away, 1.5 * u) * (.10 * u + .62 * u * u) + vec2(.30 * sin(s), -.55) * u * u + (vec2(k, hash(k * 91.7)) - .5) * .30 * u;
}
/** All covers of a wall: one great flock. Its middle swings to one side and up over the other, in heights of the picture. */
vec2 swing(float w) { float side = size.x / size.y * .5; return vec2(side * (-.46 * sin(w * 5.2) * smoothstep(0., .3, w) + 2.5 * pow(max(w - .58, 0.) / .42, 2.)), -.04 + .10 * sin(w * 7.2) - 1.2 * pow(w, 4.)); }
vec2 gather(vec2 from1, float u, float w, float k, float k2) {
  // Whoever stood beside it still flies beside it, so that the wall itself turns into the flock. It is dense in its middle and has long thin ends.
  float side = size.x / size.y * .5; vec2 slot = vec2(from1.x / side, from1.y * 2.) + (vec2(k, k2) - .5) * .5; slot *= .55 + .45 * dot(slot, slot) * .6; slot *= vec2(.32 * min(side, 1.), .18); float close = smoothstep(.30, .66, w);
  float w1 = max(w - .025 * k2 - mix(.30, .15, close) * (slot.x + .4 * slot.y + .2), 0.); vec2 mid = swing(w1);
  vec4 a = air(slot * 4.2 + vec2(w * 2.6, -w * 1.2)), b = air(slot * 9. + 3.3 - vec2(w * 2.2, w * 3.1)); vec2 folds = vec2(a.x, a.w) * mix(.15, .10, close) + vec2(b.x, b.w) * .045;
  float turn = 2.3 * sin(w1 * 3.8) + .9 * w1; vec2 there = (rot(slot * vec2(1.25 + .35 * sin(w * 6.), 1. - .30 * sin(w * 6.)), turn) + folds) * mix(1.12, .62, smoothstep(.62, 1., w));
  float j = smoothstep(.02, .80, u); vec4 l = air(from1 * 3. + w); vec2 lift = vec2(l.x, -.30 + l.w) * .20 * u * (1. - .5 * u);
  return mid + rot(mix(from1 + lift - mid, there, j), .85 * sin(3.14159 * j) * (.7 + .3 * k));
}
void main() {
  ready(); gl_Position = vec4(9., 9., 0., 1.); gl_PointSize = 1.; plane = vec2(0.); at = vec2(0.); inverse1 = vec4(0.); point1 = 1.; feather = vec4(0.); free = 0.;
  float seed, kind, flip, asOne, held; told(state.y, seed, kind, flip, asOne, held); float e = state.x, sees = box.z * ratio, cloud = flock.x; vec2 t = state.zw;
  int many = sees > 195. ? SIZES.z : sees > 110. ? SIZES.y : SIZES.x, id = gl_VertexID; if (!eyes && id >= many || eyes && box.z < 78.) return;
  float rank = eyes ? 0. : float(id) / float(many); Seat o; vec3 place = eyes ? vec3(0.) : home(id, many); vec2 p = place.xy; if (eyes) { o = perch(id, hold.z, T); p = o.at; } p.x *= flip;
  // First of all, and as cheaply as can be: does it fly at all? Nearly all of them don't.
  float rough = 0.; if (e > 0.) rough = textureLod(noise, (p + seed * 17.) * 3. / 8., 2.).x + .6 * textureLod(noise, (p + seed * 29.) * 8. / 8., 2.).x;
  float when = leaves(p, t, rough, asOne) + hash(place.z + 1.7) * .02, u = e > 0. ? clamp((e - when) / mix(.42, .58, asOne), 0., 1.) : 0.; if (asOne < .5) u = u * u * (1.5 - .5 * u);
  vec2 v = p - hold.xy; float dm = length(v); bool isNear = held > .5 && dm < .46;
  if (u <= 0. && !isNear && !(eyes && held > .5) && !(e > 0. && e > when - .03)) return;
  // A device that can't follow gets fewer and larger ones, and of a great flock only some stay to the end.
  float some = u > 0. ? step(rank, share * mix(1., .45, asOne)) : 1., stay = eyes ? 0. : 1. - smoothstep(crowd * .85, crowd * 1.15, rank), left = asOne > .5 ? mix(1., stay, smoothstep(.08, .36, u)) : 1.; if (some * left < .02) return;
  if (!eyes) { o = seat(place, many, kind, T); p = o.at * vec2(flip, 1.); v = p - hold.xy; dm = length(v); }
  if (flip < 0.) o.turn = 3.14159265 - o.turn; float k = o.k, k2 = hash(k * 57.1);
  float push = hold.z * exp(-dm * dm * 26.) * (1. - u) * (eyes ? .2 : 1.);
  p += v / max(dm, .0001) * push * (.115 + .05 * k) + vec2(-v.y, v.x) / max(dm, .02) * push * .06 * sin(T * 2.2 + k * 6.);
  p += vec2(sin(T * (3. + 2. * k) + k * 40.), cos(T * (2.6 + 2. * k2) + k2 * 40.)) * .006 * hold.z * exp(-dm * dm * 21.);
  vec2 q = seen(p), ex = vec2(cos(o.turn), sin(o.turn)), long1 = (seen(p + ex * .02) - q) / .02, across = (seen(p + vec2(-ex.y, ex.x) * .02) - q) / .02;
  float big = o.big * (eyes ? 1. + .5 * u : 1. + (1. / sqrt(max(share, .05)) - 1.) * smoothstep(0., .12, u)), light = o.light + daylight(spot, p, size.y, T), alpha = 1., bright = o.bright, beat = 1.;
  if (u > 0.) {
    vec2 to, way; float unit = box.z, scale;
    if (asOne > .5) {
      vec2 s0 = (q - size * .5) / size.y, a = gather(s0, u, cloud, k, k2), b = gather(s0, min(u + .02, 1.), cloud + .010, k, k2); to = a * size.y + size * .5; way = b - a;
      // In the great flock all are of one size, larger where it swings towards us.
      float near = 1. + .40 * sin(cloud * 5. + a.x * 2.4); unit = mix(box.z, size.y * .0066 / o.big * near * mix(1., .55, smoothstep(.7, 1., cloud)) * (.8 + .5 * k), smoothstep(.10, .60, u)); scale = left; alpha = 1. - smoothstep(.90, .985, cloud) * smoothstep(.3, .6, u);
    } else {
      float s = seed * 40.; vec2 a = fly(p, u, k, t, s), b = fly(p, u + .015, k, t, s); to = q + rot(a, box.w) * box.z; way = rot(b - a, box.w); scale = (1. + .75 * smoothstep(0., .3, u)) * (1. - .55 * smoothstep(.55, 1., u)); alpha = 1. - smoothstep(.50, .92, u);
    }
    float fr = smoothstep(0., .14, u); way = normalize(way + .000001); vec2 have = normalize(long1); way = normalize(mix(have, way, fr) + .0001);
    // The light runs through them as they lean into the turn.
    float lean = atan(way.y, way.x); light = mix(light, o.light * 1.2 + lean * 1.5 + (asOne > .5 ? to.x / size.y * 4.4 - to.y / size.y * 2. + cloud * 9. : 0.), fr); bright = mix(bright, .75 + .55 * k, fr);
    q = to; long1 = mix(long1, way * unit, fr) * scale; across = mix(across, vec2(-way.y, way.x) * unit, fr) * scale; beat = mix(1., .60 + .40 * sin(T * (17. + 6. * k2) + k * 60.), fr);
    free = smoothstep(0., .10, u);
  }
  vec3 c = eyes ? mix(vec3(1., .82, .56) * (1. + .1 * hold.z), plumage(light, o.hue, bright), smoothstep(0., .1, u)) : plumage(light, o.hue, bright); c += vec3(1., .72, .45) * push * .7;
  // Those in the middle of the open eye are its pupil.
  if (!eyes) { vec2 pupil = clamp(hold.xy, -1., 1.) * vec2(.0896, .0392) - vec2(0., .030 * (1. - hold.z)); c = mix(c, vec3(1., .90, .74), smoothstep(.062, .046, length(p - pupil)) * smoothstep(.25, .7, hold.z) * (1. - smoothstep(0., .1, u))); }
  feather = vec4(c * look.y, look.x * alpha * (eyes ? 1. - smoothstep(.4, .8, u) : 1.)); if (feather.a <= 0.) return;
  if (ball.z > 0.) plane = (box.xy + rot(p, box.w) * box.z) / ball.z;
  span(long1 * big * .86 * ratio, across * big * .46 * beat * ratio); gl_Position = vec4(q.x / size.x * 2. - 1., 1. - q.y / size.y * 2., 0., 1.);
}`;
export const BIRDS_F = `#version 300 es
precision highp float; in vec2 plane; uniform vec2 size; uniform float ratio; uniform vec3 ball; uniform vec4 clips[8]; uniform float round; out vec4 color;
${WINGS}
flat in vec4 inverse1; flat in float point1; flat in vec4 feather; flat in float free;
void main() {
  vec2 d = (gl_PointCoord - .5) * point1, w = vec2(dot(inverse1.xz, d), dot(inverse1.yw, d)); float shade, on = bird(w, shade) * feather.a; vec3 c = feather.rgb * shade;
  // In the air they belong to no cover any more: no world shades them or cuts them off.
  if (free < 1. && ball.z > 0.) {
    float l = length(plane), shut = smoothstep(1.56, 1.4, l); vec3 up = vec3(l > .0001 ? plane / l * sin(min(l, 1.57)) : plane, cos(min(l, 1.57)));
    c *= mix(mix(1., .5 + .66 * max(dot(up, normalize(vec3(-.42, -.62, .66))), 0.), round), 1., free);
    vec2 here = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio; for (int i = 0; i < 8; i++) if (clips[i].w != 0.) shut *= clamp((clips[i].z - length(here - clips[i].xy)) * clips[i].w * ratio + .5, 0., 1.);
    on *= mix(shut, 1., free);
  }
  color = vec4(c, 1.) * on;
}`;
