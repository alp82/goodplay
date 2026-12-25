/** No sign has more rows than this. */
export const ROWS = 96;

/** Where the rows of a sign begin and end, counted from its foot, from its highest one to its lowest one. */
export interface Outline {
  top: number;
  low: number;
  rows: Float32Array;
}
/** A row counts with so many pixels, and so much of it at each end doesn't. */
const [LEAST, ENDS] = [4, 0.06];
/** Reads it from the pixels of a picture: only from those of the sign itself, without its light, its dark edge and what flies around it. */
export function outlineOf(pixels: Uint8ClampedArray, { w, h, x: footX, y: footY }: { w: number; h: number; x: number; y: number }): Outline {
  const found: [y: number, from: number, to: number][] = [];
  for (let y = 0; y < h; y += 1) {
    const own: number[] = [];
    for (let x = 0; x < w; x += 1) if (pixels[(y * w + x) * 4 + 3] === 255) own.push(x);
    const end = Math.floor(own.length * ENDS);
    if (own.length >= LEAST) found.push([y, own[end]!, own[own.length - 1 - end]!]);
  }
  const [top, low] = [found[0]?.[0] ?? 0, found.at(-1)?.[0] ?? 0];
  const rows = new Float32Array(ROWS * 2);
  let next = 0;
  for (let y = top; y <= low; y += 1) {
    while (next < found.length - 1 && found[next + 1]![0] <= y) next += 1;
    // A row without anything is as long as the one above it.
    rows.set([found[next]![1] - footX, found[next]![2] - footX], (y - top) * 2);
  }
  return { top: top - footY, low: low - footY, rows: calmed(rows, low - top + 1) };
}
/** A single row that sticks out doesn't pull at those beside it. */
function calmed(rows: Float32Array, many: number): Float32Array {
  const out = new Float32Array(rows.length);
  for (let y = 0; y < many; y += 1) for (const side of [0, 1]) {
    let sum = 0;
    for (let by = -2; by <= 2; by += 1) sum += rows[Math.min(many - 1, Math.max(0, y + by)) * 2 + side]!;
    out[y * 2 + side] = sum / 5;
  }
  return out;
}
