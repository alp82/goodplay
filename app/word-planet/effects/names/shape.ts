import type { Letters, SetText } from "../../paint/letters.ts";
import { type Line, linesOf } from "./line.ts";

/** A name as a field of pixels: how far each one is from the letters, the line around them, and where each letter stands. All of it in pixels of the effects, which are larger than those of the screen. */
export interface Shape extends Line {
  w: number;
  h: number;
  /** Where the middle of the name lies, on the line on which `glass.say` stands it. */
  x: number;
  y: number;
  /** From the edge of the nearest letter to the middle of the pixel. Less than 0 is inside. */
  far: Float32Array;
  letters: { x0: number; x1: number; top: number }[];
  /** The rows of the head of a large letter and of its foot. */
  head: number;
  foot: number;
}
/** Room around the letters for what flies there: to the sides, above and below. */
const [SIDE, UP, DOWN] = [22, 17, 13];
/** So many points are looked at along each side of a pixel. */
const SUB = 3;
/** So many rows of them are one step. */
const ROWS = 40;

/** How a name is set: how large its letters are, and how large a pixel. */
export interface Setting {
  text: string;
  size: number;
  cell: number;
}
/** What is known while the letters are read. `one` is a pixel in lengths of the letters. */
interface Desk {
  letters: Letters;
  ink: Uint8Array;
  own: SetText;
  loud: number;
  room: number;
  long: number;
  one: number;
  x: number;
  foot: number;
  /** The points, and which of them lie in a letter. */
  W: number;
  H: number;
  isIn: Uint8Array;
}

/** Reads a name off its letters, in steps so short that several fit into one picture. */
export function* shapeOf(letters: Letters, ink: Uint8Array, { text, size, cell }: Setting): Generator<void, Shape> {
  const [loud, room, own] = [letters.loudness(size), letters.room(size), letters.set(text)];
  const long = own.wide[1] + (own.wide[0] - own.wide[1]) * loud + (own.many - 1) * room;
  const one = cell / size;
  const [w, h] = [Math.ceil(long / one) + 2 * SIDE, Math.ceil(1 / one) + UP + DOWN];
  const [x, foot] = [w / 2, UP + Math.round(0.74 / one)];
  const [W, H] = [w * SUB, h * SUB];
  const desk: Desk = { letters, ink, own, loud, room, long, one, x, foot, W, H, isIn: new Uint8Array(W * H) };
  const list: Shape["letters"] = [];
  for (let k = 0; k < own.glyphs.length; k += 1) {
    list.push(letterOf(desk, k));
    yield;
  }
  const away = yield* spread(desk, 1);
  const deep = yield* spread(desk, 0);
  const far = new Float32Array(w * h);
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const at = (j * SUB + 1) * W + i * SUB + 1;
      far[j * w + i] = (desk.isIn[at] ? 0.5 - Math.sqrt(deep[at]!) : Math.sqrt(away[at]!) - 0.5) / SUB;
    }
  }
  yield;
  const line = yield* linesOf(far, w, h);
  return { w, h, x, y: foot - 0.355 / one, far, letters: list, head: foot - Math.round(0.72 / one), foot, ...line };
}

/** Marks the points of one letter, and says where it stands. */
function letterOf({ letters, ink, own, loud, room, long, one, x, foot, W, H, isIn }: Desk, k: number): Shape["letters"][number] {
  const { file: { em, pad, up, down }, table: t } = letters;
  const g = own.glyphs[k]! * 8;
  const advance = t[g + 6]! + (t[g + 2]! - t[g + 6]!) * loud;
  const middle = -long / 2 + own.quiet[k]! + (own.loud[k]! - own.quiet[k]!) * loud + own.before[k]! * room;
  const half = advance / 2 + pad * 0.8;
  const [left, right] = [Math.max(0, Math.floor((x + (middle - half) / one) * SUB)), Math.min(W, Math.ceil((x + (middle + half) / one) * SUB))];
  const [high, deep] = [Math.max(0, Math.floor((foot - (up + pad) / one) * SUB)), Math.min(H, (foot + (down + pad) / one) * SUB)];
  /** How much of the letter there is in one of the two cuts. */
  const inkAt = (cut: 0 | 4, px: number, py: number) => read(letters, ink, t[g + cut]! + ((px * t[g + cut + 2]!) / advance) * em, t[g + cut + 1]! + py * em);
  const box = { x0: 999, x1: -1, top: 999 };
  for (let j = high; j < deep; j += 1) {
    const py = ((j + 0.5) / SUB - foot) * one;
    for (let i = left; i < right; i += 1) {
      const px = ((i + 0.5) / SUB - x) * one - middle;
      const much = (loud > 0 ? loud * inkAt(0, px, py) : 0) + (loud < 1 ? (1 - loud) * inkAt(4, px, py) : 0);
      if (much <= 127.5) continue;
      isIn[j * W + i] = 1;
      box.x0 = Math.min(box.x0, Math.floor(i / SUB));
      box.x1 = Math.max(box.x1, Math.floor(i / SUB));
      box.top = Math.min(box.top, Math.floor(j / SUB));
    }
  }
  return box;
}
/** The letters as distances, read between their points. */
function read({ file: { wide, tall } }: Letters, ink: Uint8Array, gx: number, gy: number): number {
  // Read a hundred thousand times for each name, so it makes no lists.
  const px = Math.min(wide - 2, Math.max(0, gx - 0.5));
  const py = Math.min(tall - 2, Math.max(0, gy - 0.5));
  const at = (Math.floor(py) * wide + Math.floor(px)) * 2;
  const fx = px % 1;
  const fy = py % 1;
  const above = ink[at]! * (1 - fx) + ink[at + 2]! * fx;
  const below = ink[at + wide * 2]! * (1 - fx) + ink[at + wide * 2 + 2]! * fx;
  return above * (1 - fy) + below * fy;
}

/** How far every point is from the nearest one that has `what`, squared and exact: first along the columns, then along the rows. */
function* spread({ isIn, W: w, H: h }: Desk, what: 0 | 1): Generator<void, Float32Array> {
  const out = new Float32Array(w * h);
  const FAR = 1e6;
  for (let i = 0; i < w; i += 1) {
    let d = FAR;
    for (let j = 0; j < h; j += 1) out[j * w + i] = d = isIn[j * w + i] === what ? 0 : d + 1;
    for (let j = h - 1; j >= 0; j -= 1) out[j * w + i] = d = Math.min(out[j * w + i]!, d + 1);
  }
  yield;
  const [row, at, edge] = [new Float32Array(w), new Int32Array(w), new Float32Array(w + 1)];
  for (let j = 0; j < h; j += 1) {
    if (j % ROWS === ROWS - 1) yield;
    for (let i = 0; i < w; i += 1) row[i] = Math.min(FAR, out[j * w + i]!) ** 2;
    lowest(row, at, edge);
    for (let i = 0, k = 0; i < w; i += 1) {
      while (edge[k + 1]! < i) k += 1;
      out[j * w + i] = (i - at[k]!) ** 2 + row[at[k]!]!;
    }
  }
  return out;
}
/** Every point of a row holds up a bowl, and only the lowest of them count: whose, and from where to where (Felzenszwalb and Huttenlocher). */
function lowest(row: Float32Array, at: Int32Array, edge: Float32Array): void {
  const meets = (i: number, o: number) => (row[i]! + i * i - row[o]! - o * o) / (2 * (i - o));
  let k = 0;
  [at[0], edge[0], edge[1]] = [0, -Infinity, Infinity];
  for (let i = 1; i < row.length; i += 1) {
    let s = meets(i, at[k]!);
    while (k > 0 && s <= edge[k]!) {
      k -= 1;
      s = meets(i, at[k]!);
    }
    k += 1;
    [at[k], edge[k], edge[k + 1]] = [i, s, Infinity];
  }
}
