/** The line around a name. */
export interface Line {
  /** Its pixels, how far along the way around the name each one lies (0 to 1), and which way is out, across and down. */
  line: Int32Array;
  along: Float32Array;
  out: Int8Array;
  /** The same line as it is drawn at rest, without steps: its pixels, and how much of the line each one has. */
  soft: Int32Array;
  much: Float32Array;
}
/** From the letters to their line, in pixels. */
export const GAP = 1.5;
/** So many rows are one step. */
const ROWS = 8;

/** A point on the way around a name, and how far along it that is. */
interface Step {
  x: number;
  y: number;
  along: number;
}

/** The pixels that lie just outside of the letters, in the order in which somebody would draw them: from the left over the top, and back below. */
export function* linesOf(far: Float32Array, w: number, h: number): Generator<void, Line> {
  const free = freeOf(far, w, h);
  yield;
  const way = wayAround(free, w, h);
  yield;
  const [line, along, soft, much]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (let k = w; k < w * (h - 1); k += 1) {
    if (k % (w * ROWS) === 0) yield;
    if (!free[k]) continue;
    const own = Math.min(1, 1.35 - Math.abs(far[k]! - GAP - 0.5));
    if (own > 0.08) {
      soft.push(k);
      much.push(own);
    }
    if (far[k - 1]! > GAP && far[k + 1]! > GAP && far[k - w]! > GAP && far[k + w]! > GAP) continue;
    line.push(k);
    along.push(alongOf(way, k % w, Math.floor(k / w)));
  }
  return { line: Int32Array.from(line), along: Float32Array.from(along), out: outOf(far, line, w), soft: Int32Array.from(soft), much: Float32Array.from(much) };
}
/** What can be reached from outside, so that there are no dots in the eye of a letter. */
function freeOf(far: Float32Array, w: number, h: number): Uint8Array {
  const free = new Uint8Array(w * h);
  // Each pixel is on it once at most.
  const open = new Int32Array(w * h);
  const ways = [-1, 1, -w, w];
  free[0] = 1;
  for (let k = 0, next = 0, many = 1; next < many; next += 1) {
    k = open[next]!;
    for (const by of ways) {
      const to = k + by;
      const isThere = by === -1 ? k % w > 0 : by === 1 ? to % w > 0 : to >= 0 && to < free.length;
      if (!isThere || free[to] || far[to]! <= GAP) continue;
      free[to] = 1;
      open[many] = to;
      many += 1;
    }
  }
  return free;
}
/** Around each piece that hangs together, which is a word as a rule. */
function wayAround(free: Uint8Array, w: number, h: number): Step[] {
  const [way, isSeen]: [Step[], Uint8Array] = [[], new Uint8Array(w * h)];
  const around = [-w, 1 - w, 1, 1 + w, w, w - 1, -1, -1 - w];
  for (let i = 1; i < w - 1; i += 1) {
    for (let j = 1; j < h - 1; j += 1) {
      const first = j * w + i;
      if (free[first] || isSeen[first]) continue;
      const path = follow(free, first, around);
      for (const [n, at] of path.entries()) way.push({ x: at % w, y: Math.floor(at / w), along: n / path.length });
      mark(free, isSeen, first, around);
    }
  }
  return way;
}
/** Goes along the edge of a piece with one hand on it, until it is back. */
function follow(free: Uint8Array, first: number, around: readonly number[]): number[] {
  const path: number[] = [];
  let [k, from] = [first, 6];
  do {
    path.push(k);
    let q = 0;
    while (q < 8 && free[k + around[(from + 1 + q) % 8]!]) q += 1;
    if (q === 8) break;
    const way = (from + 1 + q) % 8;
    k += around[way]!;
    from = (way + (way % 2 ? 5 : 6)) % 8;
  } while (k !== first && path.length < 4000);
  return path;
}
function mark(free: Uint8Array, isSeen: Uint8Array, first: number, around: readonly number[]): void {
  const inside = [first];
  isSeen[first] = 1;
  while (inside.length > 0) {
    const at = inside.pop()!;
    for (const by of around) {
      if (free[at + by] || isSeen[at + by]) continue;
      isSeen[at + by] = 1;
      inside.push(at + by);
    }
  }
}
function alongOf(way: readonly Step[], x: number, y: number): number {
  let [near, along] = [1e9, 0];
  for (const one of way) {
    const d = (one.x - x) ** 2 + (one.y - y) ** 2;
    if (d < near) [near, along] = [d, one.along];
  }
  return along;
}
function outOf(far: Float32Array, line: readonly number[], w: number): Int8Array {
  const out = new Int8Array(line.length * 2);
  for (const [n, k] of line.entries()) {
    for (const [by, x, y] of [[-1, 1, 0], [1, -1, 0], [-w, 0, 1], [w, 0, -1]] as const) {
      if (far[k + by]! > GAP) continue;
      out[n * 2] ||= x;
      out[n * 2 + 1] ||= y;
    }
  }
  return out;
}
