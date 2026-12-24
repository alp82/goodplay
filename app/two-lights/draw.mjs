// Draws the picture at the end of every page: mountains in haze, a ring that is broken like the one of our mark, and somebody who looks at it.
// It has light and shade only. The two colors come from .two-lights in app.css.
// node app/two-lights/draw.mjs   (takes about a minute)
import sharp from "sharp";
import { layered, noiseFrom, randomFrom, smooth } from "./noise.mjs";
import { makeTerrain } from "./terrain.mjs";

const [WIDTH, HEIGHT] = [2400, 600];
/** So many rays each way for one pixel. */
const RAYS = 2;
const EYE = 1.55;
/** Half of what the eye sees across, and where the horizon is from the top. */
const [HALF, HORIZON] = [Math.tan(0.62), 0.645];
const FARTHEST = 44;
const RING = { height: 1.5, away: 13.5, radius: 1.5, thick: 0.145, deep: 0.13 };
/** Where somebody stands, and how tall they are, in parts of the width. */
const [STANDS, TALL] = [-0.013, 0.0275];

const unit = (...sides) => sides.map((side) => side / Math.hypot(...sides));
const SUN = unit(0.05, 0.13, 1);
/** The mountains get their light from the side, or they would be flat. */
const LIGHT = unit(-0.55, 0.42, 0.55);
const [grain, cloud, crack] = [noiseFrom(11), noiseFrom(5), noiseFrom(77)];
const { height, cell } = makeTerrain();

function glow(x, y, z) {
  const away = Math.acos(Math.min(1, x * SUN[0] + y * SUN[1] + z * SUN[2]));
  return 0.52 * Math.exp(-away * away * 26) + 0.3 * Math.exp(-away * 2.4);
}
const hazeAt = (x, y, z) => 0.17 + 0.95 * glow(x, Math.max(y, 0), z);

function sky(x, y, z) {
  const [turn, rise] = [Math.atan2(x, z), y / Math.hypot(x, z)];
  const [u, v] = [turn * 2.6, rise * 8.5 - turn * 0.35];
  const [windX, windY] = [layered(cloud, u + 3, v + 9, 4), layered(cloud, u - 7, v + 2, 4)];
  const clouds = layered(cloud, u * 1.3 + 0.75 * windX + 7, v * 1.5 + 0.7 * windY, 8);
  const veil = layered(cloud, turn * 9 + windX, rise * 40 + 1.5 * windY, 6);
  return Math.max(0.04, (0.33 + glow(x, y, z)) * (1 + 1.25 * clouds + 0.3 * veil));
}

/** How much of the haze lies before something that far away. It is thick in the valley and thin above. */
function hazeBefore(y, away) {
  const slope = 3.4 * y;
  const through = Math.abs(slope) < 1e-5 ? away : (1 - Math.exp(-slope * away)) / slope;
  return 1 - Math.exp(-(0.55 * Math.exp(-3.4 * (EYE - 0.35)) * through + 0.026 * away));
}

/** Where a ray meets the ring: on its front, or on its inside behind that. */
function meetRing(x, y, z) {
  for (let step = 0; step <= 10; step++) {
    const away = (RING.away - RING.deep + (2 * RING.deep * step) / 10) / z;
    const [across, up] = [x * away, EYE + y * away - RING.height];
    // The angle is 0 at the top, where the ring is broken.
    const [radius, angle] = [Math.hypot(across, up), Math.atan2(across, up)];
    const rough = 0.0288 * Math.max(0, crack(angle * 9, step * 0.1) - 0.25) + 0.004 * crack(angle * 60, step * 0.3);
    if (radius <= RING.radius - RING.thick + rough || radius >= RING.radius + RING.thick * 0.55 - rough * 1.6) continue;
    const gap = (0.2 + 0.05 * crack(radius * 16, 3.3) + 0.03 * crack(radius * 50, 8)) * (angle > 0 ? 1 : 0.85);
    if (Math.abs(angle - 0.02) <= gap) continue;
    const light = 0.035 + 0.1 * Math.max(0, -Math.sin(angle)) * (step === 0 ? 1 : 1.7);
    if (step > 0) return { away, light: light * 0.8 };
    const groove = Math.abs(radius - RING.radius + 0.02) < 0.012 ? 0.6 : 1;
    const joint = Math.abs(((((angle * 22) / Math.PI) % 1) + 1) % 1 - 0.5) > 0.475 ? 0.55 : 1;
    return { away, light: light * groove * joint };
  }
  return null;
}

/** How far a ray goes until it meets the land, or null. */
function meetLand(x, y, z) {
  const above = (away) => EYE + y * away - height(x * away, z * away) - 0.0015 * away;
  let [away, before] = [0.25, 0.25];
  while (away < FARTHEST) {
    if (y > 0 && EYE + y * away > 7) return null;
    const free = above(away);
    if (free < 0) {
      for (let i = 0; i < 7; i++) {
        const middle = (before + away) / 2;
        if (above(middle) < 0) away = middle;
        else before = middle;
      }
      return away;
    }
    before = away;
    away += Math.max(0.004 + 0.0009 * away, (free + 0.0015 * away) * 0.14);
  }
  return null;
}

function lightOnLand(x, z, away) {
  const [here, step] = [height(x, z), Math.max(cell, 0.0012 * away)];
  const [nx, ny, nz] = unit(height(x - step, z) - height(x + step, z), 2 * step, height(x, z - step) - height(x, z + step));
  let open = 1;
  for (let far = 0.05; far < 3.2; far *= 1.28) open = Math.min(open, smooth(-0.02 * far - 0.004, 0.1 * far, here + LIGHT[1] * far - height(x + LIGHT[0] * far, z + LIGHT[2] * far)));
  const snow = smooth(0.55, 0.8, ny) * smooth(1.1, 2.1, here + 0.4 * grain(x * 3, z * 3));
  return (0.3 + 0.55 * snow) * (Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) * open * 0.62 + 0.05 * ny);
}

/** The hill in front, from the top and in parts of the width. */
const hill = (x) =>
  0.2115 - 0.012 * Math.exp(-(((x - 0.004) / 0.05) ** 2)) + 0.208 * x * x * (x < 0 ? 1.1 : 0.8) + 0.0022 * grain(x * 38, 2.2) + 0.001 * grain(x * 110, 5.1) + 0.0005 * grain(x * 340, 1.1);

/** Head, coat, its hem, legs, a staff and the arm that holds it: from where to where, and how thick at both ends. */
const SOMEBODY = [
  [0.01, 0.905, 0.01, 0.9051, 0.082, 0.082],
  [0, 0.8, -0.015, 0.4, 0.105, 0.155],
  [-0.02, 0.5, -0.085, 0.26, 0.13, 0.115],
  [-0.05, 0.4, -0.075, 0, 0.055, 0.035],
  [0.05, 0.4, 0.085, 0, 0.055, 0.035],
  [0.235, 0, 0.2, 1.02, 0.014, 0.014],
  [0.06, 0.74, 0.205, 0.56, 0.045, 0.03],
];
const FEET = hill(STANDS);
function isSomebody(x, y) {
  const [u, v] = [(x - STANDS) / TALL, (FEET - y) / TALL + 0.03];
  if (Math.abs(u) > 0.6 || v < -0.1 || v > 1.1) return false;
  return SOMEBODY.some(([ax, ay, bx, by, from, to]) => {
    const [dx, dy] = [bx - ax, by - ay];
    const along = Math.min(1, Math.max(0, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(u - ax - dx * along, v - ay - dy * along) < from + (to - from) * along;
  });
}

/** The light at a place of the picture, from the middle and from the top in parts of the width. */
function lightAt(x, y) {
  const deep = y - hill(x);
  if (deep > 0) return 0.03 + 0.05 * Math.exp(-((x / 0.12) ** 2)) * (1 - smooth(0, 0.02, deep));
  if (isSomebody(x, y)) return 0.03 + 0.01 * Math.exp(-((x / 0.12) ** 2));
  const ray = unit(2 * x * HALF, 2 * ((HORIZON * HEIGHT) / WIDTH - y) * HALF, 1);
  const [haze, land, ring] = [hazeAt(...ray), meetLand(...ray), meetRing(...ray)];
  if (ring && (land === null || ring.away < land)) {
    const before = 0.72 * hazeBefore(ray[1], ring.away);
    return ring.light * (1 - before) + haze * before;
  }
  const before = land === null ? 0.6 * smooth(0.09, -0.01, ray[1]) : hazeBefore(ray[1], land);
  return (land === null ? sky(...ray) : lightOnLand(ray[0] * land, ray[2] * land, land)) * (1 - before) + haze * before;
}

const chance = randomFrom(3);
const pixels = Buffer.alloc(WIDTH * HEIGHT);
for (let at = 0; at < pixels.length; at++) {
  let sum = 0;
  for (let ray = 0; ray < RAYS * RAYS; ray++) {
    const [x, y] = [(at % WIDTH) + ((ray % RAYS) + 0.5) / RAYS, Math.floor(at / WIDTH) + (Math.floor(ray / RAYS) + 0.5) / RAYS];
    sum += lightAt(x / WIDTH - 0.5, y / WIDTH);
  }
  const light = (sum / (RAYS * RAYS)) * 1.32;
  // A little chance keeps the sky from falling into steps.
  pixels[at] = Math.min(255, ((light * (1 + light * 0.12)) / (1 + light * 0.42)) ** 0.8 * 255 + chance());
}
await sharp(pixels, { raw: { width: WIDTH, height: HEIGHT, channels: 1 } }).webp({ quality: 82, effort: 6 }).toFile(new URL("./picture.webp", import.meta.url).pathname);
