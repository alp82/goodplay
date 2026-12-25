/** The files that a planet in the browser is made of. Each has the fingerprint of its content in its name, so a browser keeps it for good. */
export const PLANET = "/planet";

const FILE = /^(?:map|far|mid|near)-[a-z0-9-]{1,40}\.(?:bin|webp)$/;
export const isPlanetFile = (name: string): boolean => FILE.test(name);
export const planetFile = (name: string): string => `${PLANET}/${name}`;

/** What the server answers about a map that numbers its games in another way than the newest one. */
export const OTHER_MAP = 409;

/** What stands before the lists of a map. */
export interface MapHead {
  rings: number;
  start: { lat: number; lon: number };
  regions: { name: string; level: number; lat: number; lon: number }[];
  /** The sheet of each tile, or null while it isn't made yet. In the order of `TIERS`. */
  sheets: (string | null)[][];
  games: number;
}

/** All games of a map, in the order of their cells. */
export interface MapGames {
  ids: Uint32Array;
  cells: Uint32Array;
  isLarge: Uint8Array;
  /** How far each stands out of the ground, from 0 to `HIGHEST_PEAK`: the best are the mountains. */
  peaks: Uint8Array;
  /** The color of each cover, which is there long before its picture. Three numbers each. */
  colors: Uint8Array;
}

export const HIGHEST_PEAK = 127;
/** A step between two cells that is this large goes on with the next number. */
const GOES_ON = 255;

export function writeMapFile(head: MapHead, { ids, cells, isLarge, peaks, colors }: MapGames): Uint8Array {
  const words = new TextEncoder().encode(JSON.stringify(head));
  const steps: number[] = [];
  let last = -1;
  for (const cell of cells) {
    let step = cell - last;
    for (; step >= GOES_ON; step -= GOES_ON) steps.push(GOES_ON);
    steps.push(step);
    last = cell;
  }
  const idsAt = 8 + Math.ceil(words.length / 4) * 4;
  const file = new Uint8Array(idsAt + ids.length * 8 + steps.length);
  const numbers = new DataView(file.buffer);
  numbers.setUint32(0, words.length, true);
  numbers.setUint32(4, steps.length, true);
  file.set(words, 8);
  for (const [index, id] of ids.entries()) numbers.setUint32(idsAt + index * 4, id, true);
  let at = idsAt + ids.length * 4;
  file.set(isLarge.map((large, index) => (large << 7) | peaks[index]!), at);
  file.set(colors, (at += ids.length));
  file.set(steps, at + ids.length * 3);
  return file;
}

export function readMapFile(buffer: ArrayBuffer): { head: MapHead; games: MapGames } {
  const file = new Uint8Array(buffer);
  const numbers = new DataView(buffer);
  const length = numbers.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(file.subarray(8, 8 + length))) as MapHead;
  const count = head.games;
  const idsAt = 8 + Math.ceil(length / 4) * 4;
  const ids = Uint32Array.from({ length: count }, (_, index) => numbers.getUint32(idsAt + index * 4, true));
  let at = idsAt + count * 4;
  const shapes = file.subarray(at, at + count);
  const colors = file.slice((at += count), at + count * 3);
  const steps = file.subarray(at + count * 3, at + count * 3 + numbers.getUint32(4, true));
  const cells = new Uint32Array(count);
  let [last, game] = [-1, 0];
  for (const step of steps) {
    last += step;
    if (step !== GOES_ON) cells[game++] = last;
  }
  return { head, games: { ids, cells, isLarge: shapes.map((shape) => shape >> 7), peaks: shapes.map((shape) => shape & HIGHEST_PEAK), colors } };
}

/** So many covers a browser may ask for at once. */
export const COVERS_AT_ONCE = 120;

/** Many small files in one answer, each after its length. One that isn't there has none. */
export function writeCovers(covers: (Uint8Array | null)[]): Uint8Array {
  const all = new Uint8Array(covers.reduce((sum, cover) => sum + 4 + (cover?.length ?? 0), 0));
  const numbers = new DataView(all.buffer);
  let at = 0;
  for (const cover of covers) {
    numbers.setUint32(at, cover?.length ?? 0, true);
    if (cover) all.set(cover, at + 4);
    at += 4 + (cover?.length ?? 0);
  }
  return all;
}

export function readCovers(buffer: ArrayBuffer): Uint8Array<ArrayBuffer>[] {
  const numbers = new DataView(buffer);
  const covers: Uint8Array<ArrayBuffer>[] = [];
  for (let at = 0; at + 4 <= buffer.byteLength; ) {
    const length = numbers.getUint32(at, true);
    covers.push(new Uint8Array(buffer, at + 4, length));
    at += 4 + length;
  }
  return covers;
}
