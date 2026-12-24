#version 300 es
// A controller of our own in a dark studio. x is to the right, y up from its face and z away from whoever holds it.
// Every pass sends one ray through each pixel and follows its light. draw.mjs adds many of them up.
precision highp float;
precision highp int;

uniform vec2 size;
uniform int pass;
uniform vec3 eye;
uniform vec3 aim;
/** Half of what is seen across, at a distance of 1. */
uniform float lens;
/** How far below the horizon the haze is brightest, at a distance of 1. */
uniform float glow;
out vec4 light;

// Chance

uvec3 state;
vec3 chance() {
  state = state * 1664525u + 1013904223u;
  state.x += state.y * state.z;
  state.y += state.z * state.x;
  state.z += state.x * state.y;
  state ^= state >> 16u;
  state.x += state.y * state.z;
  state.y += state.z * state.x;
  state.z += state.x * state.y;
  return vec3(state) / 4294967296.0;
}

// Shapes, each as the distance to its surface

/** Where two shapes meet they flow into each other, over so wide a seam. */
float melt(float a, float b, float wide) {
  float near = max(0.0, wide - abs(a - b)) / wide;
  return min(a, b) - near * near * wide * 0.25;
}
float carve(float from, float what, float wide) {
  return -melt(-from, what, wide);
}
float box(vec3 p, vec3 half_, float soft) {
  vec3 q = abs(p) - half_ + soft;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - soft;
}
float disc(vec3 p, float radius, float high, float soft) {
  vec2 q = vec2(length(p.xz) - radius, abs(p.y) - high) + soft;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - soft;
}
/** A rod with a thickness for each end. */
float rod(vec3 p, vec3 a, vec3 b, float from, float to) {
  float along = clamp(dot(p - a, b - a) / dot(b - a, b - a), 0.0, 1.0);
  return length(p - mix(a, b, along)) - mix(from, to, smoothstep(0.0, 1.0, along));
}

// The controller. Both sides are alike, but for what the thumbs press.

const vec2 STICK = vec2(0.82, -0.4);
const vec2 PRESS = vec2(2.04, 0.3);
/** Its face is a little round. */
float face(vec2 p) {
  return 0.44 - 0.035 * p.x * p.x - 0.06 * p.y * p.y;
}

float shell(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  // Its back is bent a little, away from the forefingers.
  float body = box(p + vec3(0, 0, 0.05 + 0.045 * p.x * p.x), vec3(2.2, 0.46, 1.27), 0.44);
  body = melt(body, rod(q, vec3(1.9, -0.16, 0.38), vec3(2.12, -0.16, 0.1), 0.74, 0.8), 0.5);
  body = melt(body, rod(q, vec3(2.1, -0.24, 0.0), vec3(2.66, -0.66, -1.9), 0.84, 0.6), 0.75);
  body = carve(body, face(p.xz) - p.y, 0.2);
  // The sticks stand in wells with a lip.
  float well = length(q.xz - STICK);
  float edge = face(STICK);
  body = melt(body, length(vec2(well - 0.585, p.y - edge + 0.01)) - 0.04, 0.08);
  body = carve(body, max(well - 0.545, edge - 0.55 - p.y), 0.03);
  // What the thumbs press lies in a shallow dish.
  return carve(body, length(q - vec3(PRESS.x, 3.32, PRESS.y)) - 3.09, 0.06);
}

float stick(vec3 p, vec2 leans) {
  p.y -= face(STICK);
  p.xz -= leans * p.y;
  float high = p.y - 0.37 + dot(leans, p.xz);
  float radius = length(p.xz);
  float cap = disc(vec3(p.x, high, p.z), 0.45, 0.08, 0.06);
  // The hollow for a thumb, and teeth around the edge.
  cap = carve(cap, length(vec2(radius, high - 0.95)) - 0.925, 0.035);
  cap += 0.007 * cos(atan(p.x, p.z) * 56.0) * smoothstep(0.05, 0.0, abs(radius - 0.45));
  float stem = disc(p - vec3(0, 0.1, 0), 0.16, 0.3, 0.03);
  float ball = length(p + vec3(0, 0.38, 0)) - 0.42;
  return min(cap, melt(stem, ball, 0.1));
}

float plus(vec3 p) {
  p.y -= 0.27;
  float arms = min(box(p, vec3(0.54, 0.17, 0.18), 0.045), box(p, vec3(0.18, 0.17, 0.54), 0.045));
  return carve(arms, length(p - vec3(0, 1.5, 0)) - 1.385, 0.04);
}

float button(vec3 p) {
  p.y -= 0.27;
  // Its top is a piece of a ball.
  return -melt(-disc(p, 0.205, 0.2, 0.05), -(length(p + vec3(0, 0.62, 0)) - 0.80), 0.04);
}

/** The case, the sticks, and all that is pressed: the last lets the light glide off most. */
vec3 parts(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec3 r = q - vec3(PRESS.x, 0, PRESS.y);
  float pressed;
  if (p.x < 0.0) pressed = plus(r);
  else {
    // The four lie around their middle.
    r.xz = abs(r.xz);
    if (r.z > r.x) r.xz = r.zx;
    pressed = button(r - vec3(0.4, 0, 0));
  }
  // Two small ones in the middle, and one for each forefinger.
  pressed = min(pressed, box(q - vec3(0.32, 0.41, 0.46), vec3(0.14, 0.05, 0.055), 0.045));
  pressed = min(pressed, box(q - vec3(1.72, 0.0, 1.02), vec3(0.72, 0.22, 0.2), 0.16));
  vec2 leans = p.x < 0.0 ? vec2(-0.05, 0.1) : vec2(0.1, 0.03);
  return vec3(shell(p), stick(vec3(p.x - sign(p.x) * STICK.x, p.y, p.z - STICK.y), leans), pressed);
}

float nearest(vec3 p) {
  vec3 away = parts(p);
  return min(away.x, min(away.y, away.z));
}

/** How much light it throws in all directions, and how rough it is. */
vec2 surface(vec3 p) {
  vec3 away = parts(p);
  if (away.x < min(away.y, away.z)) return vec2(0.05, 0.4);
  return away.y < away.z ? vec2(0.05, 0.55) : vec2(0.05, 0.27);
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(1, -1) * 0.0008;
  return normalize(e.xyy * nearest(p + e.xyy) + e.yyx * nearest(p + e.yyx) + e.yxy * nearest(p + e.yxy) + e.xxx * nearest(p + e.xxx));
}

/** How far a ray goes until something is there, or -1. */
float march(vec3 from, vec3 to, float end) {
  float away = 0.0;
  for (int i = 0; i < 220 && away < end; i++) {
    float free = nearest(from + to * away);
    if (free < 0.0004) return away;
    away += free * 0.8;
  }
  return -1.0;
}

// The studio

struct Lamp { vec3 at, across, up; float strong; };
/** Not a list: a driver for NVIDIA cards finds only darkness in one when `which` changes with every pass. */
Lamp lampAt(int which) {
  // Behind it and wide, for the edges
  if (which == 0) return Lamp(vec3(0, 2.6, 6.5), vec3(4.6, 0, 0), vec3(0, 0.8, 0.5), 26.0);
  // One on each side
  if (which == 1) return Lamp(vec3(-6.0, 1.9, 1.2), vec3(0.4, 0, 2.2), vec3(0, 1.2, 0), 17.0);
  if (which == 2) return Lamp(vec3(6.0, 1.9, 1.2), vec3(-0.4, 0, 2.2), vec3(0, 1.2, 0), 17.0);
  // And very little from above
  return Lamp(vec3(0, 7.5, -1.0), vec3(3.4, 0, 0), vec3(0, 0, 1.2), 1.0);
}

/** What comes back from a surface: a little everywhere, and a sheen where it mirrors. */
float shine(vec3 normal, vec3 toEye, vec3 toLight, vec2 like) {
  float facing = dot(normal, toLight);
  float seen = dot(normal, toEye);
  if (facing <= 0.0 || seen <= 0.0) return 0.0;
  vec3 half_ = normalize(toEye + toLight);
  float a = like.y * like.y;
  float along = dot(normal, half_);
  float spread = a * a / (3.14159 * pow(along * along * (a * a - 1.0) + 1.0, 2.0));
  float k = a * 0.5;
  float hidden = 0.25 / ((seen * (1.0 - k) + k) * (facing * (1.0 - k) + k));
  float mirror = 0.045 + 0.955 * pow(1.0 - dot(toEye, half_), 5.0);
  return facing * (like.x / 3.14159 + spread * hidden * mirror);
}

/** Straight from one of the lamps. Each pass takes the next one. */
float lit(vec3 p, vec3 normal, vec3 toEye, vec2 like, int which) {
  Lamp lamp = lampAt(which % 4);
  vec3 c = chance() * 2.0 - 1.0;
  vec3 way = lamp.at + lamp.across * c.x + lamp.up * c.y - p;
  float far = length(way);
  vec3 toLight = way / far;
  float back = shine(normal, toEye, toLight, like);
  if (back <= 0.0 || march(p, toLight, 6.0) >= 0.0) return 0.0;
  float wide = 4.0 * abs(dot(cross(lamp.across, lamp.up), toLight));
  return 4.0 * back * lamp.strong * wide / (far * far);
}

/** The haze behind it. It is brightest where the light comes from. */
float haze(vec3 to) {
  vec2 way = vec2(atan(to.x, to.z), to.y / length(to.xz));
  return 0.3 * exp(-pow(way.x / 0.6, 2.0) - pow((way.y + glow) / 0.22, 2.0));
}

vec3 anyWay(vec3 normal, vec3 c) {
  float turn = c.x * 6.28319;
  float up = c.y * 2.0 - 1.0;
  return normalize(normal + vec3(sqrt(1.0 - up * up) * vec2(cos(turn), sin(turn)), up) * 0.999);
}

void main() {
  state = uvec3(gl_FragCoord.xy, pass) + 17u;
  chance();
  chance();
  vec3 c = chance();
  vec2 at = ((gl_FragCoord.xy + c.xy) * 2.0 - size) / size.x * lens;
  vec3 ahead = normalize(aim - eye);
  vec3 to = normalize(ahead + vec3(at.x, 0, 0) + vec3(0, ahead.z, -ahead.y) * at.y);
  vec3 from = eye;
  float sum = 0.0, part = 1.0;
  for (int bounce = 0; bounce < 3; bounce++) {
    float away = march(from, to, 16.0);
    if (away < 0.0) {
      sum += part * haze(to);
      break;
    }
    from += to * away;
    vec3 normal = normalAt(from);
    vec2 like = surface(from);
    from += normal * 0.003;
    sum += part * min(lit(from, normal, -to, like, pass + bounce), 30.0);
    // On from here: mirrored a little unclearly, or anywhere.
    c = chance();
    float mirror = 0.045 + 0.955 * pow(1.0 - max(0.0, dot(normal, -to)), 5.0) * (1.0 - like.y * 0.6);
    if (c.z < 0.5) {
      to = normalize(mix(reflect(to, normal), anyWay(normal, c), like.y * like.y));
      if (dot(to, normal) <= 0.0) break;
      part *= mirror * 2.0;
    } else {
      to = anyWay(normal, c);
      part *= like.x * 2.0;
    }
  }
  light = vec4(sum);
}
