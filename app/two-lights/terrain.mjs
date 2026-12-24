// A valley between two ranges of mountains, and the rain that has washed them out.
import { noiseFrom, randomFrom, ridged, smooth } from "./noise.mjs";

/** So many heights lie along each side of the land, which is so wide. */
const [CELLS, SIZE] = [2048, 44];
const CELL = SIZE / CELLS;
/** The corner on the left, a little behind whoever looks. */
const [LEFT, NEAR] = [-22, -1];
const DROPS = 1_400_000;
/** A drop takes earth from so many cells around it. */
const REACH = 3;

const rock = noiseFrom(11);
const bend = noiseFrom(29);

function heightAt(x, z) {
  const ridge = ridged(rock, (x + 1.4 * bend(x * 0.13, z * 0.13)) * 0.125, (z + 1.4 * bend(x * 0.13 + 50, z * 0.13)) * 0.125, 6);
  const fromMiddle = Math.abs(x - 0.66 * Math.sin(z * 0.16 + 0.5));
  const valley = (1 + z * 0.12) / 2;
  const side = smooth(valley, valley + 3.2 + z * 0.12, fromMiddle);
  const far = smooth(20, 34, z);
  const mountain = 2.9 * ridge * ridge * (0.25 + 0.9 * side) * (0.22 + 0.78 * smooth(1.5, 11, z));
  return (0.15 + mountain + 0.8 * far * ridge) * (0.12 + 0.88 * Math.max(side, far * 0.5));
}

function each(heights, change) {
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) heights[j * CELLS + i] = change(LEFT + i * CELL, NEAR + j * CELL, heights[j * CELLS + i]);
}

/** Which cells a drop digs in, and how much in each. */
function shovel() {
  const cells = [];
  for (let y = -REACH; y <= REACH; y++) for (let x = -REACH; x <= REACH; x++) if (Math.hypot(x, y) < REACH) cells.push([y * CELLS + x, REACH - Math.hypot(x, y)]);
  const all = cells.reduce((sum, [, part]) => sum + part, 0);
  return cells.map(([cell, part]) => [cell, part / all]);
}

/** Drops run down, take earth along where they are fast and leave it where they are slow. */
function rain(heights) {
  const random = randomFrom(7);
  const digs = shovel();
  const isOutside = (x, y) => Math.min(x, y) < REACH + 1 || Math.max(x, y) > CELLS - REACH - 3;
  for (let drop = 0; drop < DROPS; drop++) {
    let [x, y] = [REACH + 1 + random() * (CELLS - 2 * REACH - 4), REACH + 1 + random() * (CELLS - 2 * REACH - 4)];
    let [goesX, goesY, speed, water, earth] = [0, 0, 1, 1, 0];
    for (let step = 0; step < 70; step++) {
      const cell = Math.floor(y) * CELLS + Math.floor(x);
      const [u, v] = [x % 1, y % 1];
      const [a, b, c, d] = [heights[cell], heights[cell + 1], heights[cell + CELLS], heights[cell + CELLS + 1]];
      const before = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      goesX = goesX * 0.08 - ((b - a) * (1 - v) + (d - c) * v) * 0.92;
      goesY = goesY * 0.08 - ((c - a) * (1 - u) + (d - b) * u) * 0.92;
      const length = Math.hypot(goesX, goesY);
      if (length < 1e-9) break;
      goesX /= length;
      goesY /= length;
      x += goesX;
      y += goesY;
      if (isOutside(x, y)) break;
      const climbs = between(heights, x, y) - before;
      const carries = Math.max(-climbs, 0.01) * speed * water * 4;
      if (climbs > 0 || earth > carries) {
        const left = climbs > 0 ? Math.min(climbs, earth) : (earth - carries) * 0.3;
        earth -= left;
        heights[cell] += left * (1 - u) * (1 - v);
        heights[cell + 1] += left * u * (1 - v);
        heights[cell + CELLS] += left * (1 - u) * v;
        heights[cell + CELLS + 1] += left * u * v;
      } else {
        const taken = Math.min((carries - earth) * 0.3, -climbs);
        for (const [offset, part] of digs) heights[cell + offset] -= taken * part;
        earth += taken;
      }
      speed = Math.sqrt(Math.max(0, speed * speed - climbs * 4));
      water *= 0.985;
    }
  }
}

/** The height between four cells. */
function between(heights, x, y) {
  const cell = Math.floor(y) * CELLS + Math.floor(x);
  const [u, v] = [x % 1, y % 1];
  return (heights[cell] * (1 - u) + heights[cell + 1] * u) * (1 - v) + (heights[cell + CELLS] * (1 - u) + heights[cell + CELLS + 1] * u) * v;
}

/** Without it single drops can be seen. */
function soften(heights) {
  const from = heights.slice();
  for (let j = 1; j < CELLS - 1; j++) {
    for (let i = 1; i < CELLS - 1; i++) {
      const at = j * CELLS + i;
      const beside = from[at - 1] + from[at + 1] + from[at - CELLS] + from[at + CELLS];
      const corners = from[at - CELLS - 1] + from[at - CELLS + 1] + from[at + CELLS - 1] + from[at + CELLS + 1];
      heights[at] = from[at] * 0.36 + 0.12 * beside + 0.04 * corners;
    }
  }
}

/** The land as a function: how high it is at a place. The finest step on it is `cell`. */
export function makeTerrain() {
  const heights = new Float32Array(CELLS * CELLS);
  // The rain counts in cells.
  each(heights, (x, z) => heightAt(x, z) / CELL);
  rain(heights);
  each(heights, (_x, _z, height) => height * CELL);
  soften(heights);
  soften(heights);
  // Bare rock above the valley.
  each(heights, (x, z, height) => height + smooth(0.25, 1.2, height) * (0.17 * (ridged(rock, x * 1.05 + 4, z * 1.05, 5) - 0.45) + 0.05 * rock(x * 5, z * 5)));
  const height = (x, z) => {
    const [u, v] = [(x - LEFT) / CELL, (z - NEAR) / CELL];
    return Math.min(u, v) < 1 || Math.max(u, v) >= CELLS - 2 ? -1 : between(heights, u, v);
  };
  return { height, cell: CELL };
}
