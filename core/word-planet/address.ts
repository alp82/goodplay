/** The file with which the planet of words begins in the browser. It has no words in it: those come with the page. */
export const WORD_PLANET = "/planet/words";
/** So many games stand in the open tower of a word. More of them come when somebody opens it. */
export const IN_TOWER = 15;
export const SHOW = 5;
/** So many games stand on the wall of a word at most. */
export const LIST = 240;
export const NONE = 65535;

export interface WordFile {
  /** For each game its number on the map of the planet of all games. Its covers are asked for by that. */
  places: Uint32Array;
  /** The color of each cover, three numbers each. */
  colors: Uint8Array;
  /** How many games have each word. */
  counts: Uint16Array;
  /** The best games of each word, `IN_TOWER` for each, by their number in this file, and `NONE` behind the last. */
  best: Uint16Array;
  /** Positions of the five narrow covers in best, in display order. */
  tower?: Uint8Array;
}

export function writeWordFile({ places, colors, counts, best, tower }: WordFile): Uint8Array {
  const file = new Uint8Array(8 + places.length * 4 + counts.length * 2 + best.length * 2 + colors.length + (tower?.length ?? 0));
  const numbers = new DataView(file.buffer);
  numbers.setUint32(0, places.length, true);
  numbers.setUint32(4, counts.length, true);
  let at = 8;
  for (const place of places) numbers.setUint32((at += 4) - 4, place, true);
  for (const list of [counts, best]) for (const number of list) numbers.setUint16((at += 2) - 2, number, true);
  file.set(colors, at);
  if (tower) file.set(tower, at + colors.length);
  return file;
}

export function readWordFile(buffer: ArrayBuffer): WordFile {
  const numbers = new DataView(buffer);
  const [games, words] = [numbers.getUint32(0, true), numbers.getUint32(4, true)];
  let at = 8;
  const places = Uint32Array.from({ length: games }, () => numbers.getUint32((at += 4) - 4, true));
  const shorts = (length: number) => Uint16Array.from({ length }, () => numbers.getUint16((at += 2) - 2, true));
  const [counts, best] = [shorts(words), shorts(words * IN_TOWER)];
  const end = at + games * 3;
  const extra = buffer.byteLength === end + words * SHOW ? { tower: new Uint8Array(buffer, end) } : {};
  return { places, counts, best, ...extra, colors: new Uint8Array(buffer, at, games * 3) };
}
