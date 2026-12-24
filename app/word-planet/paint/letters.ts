/** Where every baked letter lies, and how far apart letters stand. Two cuts of one font: the loud one for large words, the quiet one for small ones, and anything between. */
interface Face {
  glyphs: Record<string, [x: number, y: number, advance: number]>;
  kern: Record<string, number>;
  space: number;
}
export interface LettersFile {
  wide: number;
  tall: number;
  em: number;
  pad: number;
  up: number;
  down: number;
  faces: [Face, Face];
}
/** One text, set once: which letters, and where the middle of each stands in both cuts, in lengths of the size and from its beginning. */
export interface SetText {
  glyphs: Uint16Array;
  loud: Float32Array;
  quiet: Float32Array;
  wide: [loud: number, quiet: number];
  /** Letters and spaces, for the room between them. */
  many: number;
  /** How many letters and spaces come before each letter. */
  before: Float32Array;
}
export const SIGNS = { mood: "\ue000", action: "\ue001", brains: "\ue002", building: "\ue003", story: "\ue004", world: "\ue005", good: "\ue006" } as const;

export class Letters {
  readonly file: LettersFile;
  /** For the graphics side: middle and advance of each letter in both cuts, eight numbers each. */
  readonly table: Float32Array;
  readonly many: number;
  readonly #at = new Map<string, number>();
  readonly #set = new Map<string, SetText>();
  constructor(file: LettersFile) {
    this.file = file;
    const [loud, quiet] = file.faces;
    const all = Object.keys(loud.glyphs);
    this.many = all.length;
    this.table = new Float32Array(all.length * 8);
    for (const [k, letter] of all.entries()) {
      this.#at.set(letter, k);
      this.table.set([...loud.glyphs[letter]!, 0, ...quiet.glyphs[letter]!, 0], k * 8);
    }
  }
  /** Large words are loud, small ones quiet, and what grows goes over from one to the other. */
  loudness(size: number): number {
    const t = Math.min(1, Math.max(0, (size - 15) / 21));
    return t * t * (3 - 2 * t);
  }
  /** Large letters stand closer together. */
  room(size: number): number {
    return size > 40 ? -0.03 : size < 13 ? 0.004 : 0.004 - ((size - 13) / 27) * 0.034;
  }
  set(text: string): SetText {
    let own = this.#set.get(text);
    if (own) return own;
    const { faces } = this.file;
    const letters = [...text.normalize("NFC")];
    const glyphs: number[] = [];
    const [places, before]: [[number[], number[]], number[]] = [[[], []], []];
    const x: [number, number] = [0, 0];
    let last = "";
    for (const [k, letter] of letters.entries()) {
      const isSpace = letter.trim() === "";
      const known = isSpace ? letter : this.#at.has(letter) ? letter : this.#at.has(plain(letter)) ? plain(letter) : "?";
      for (const f of [0, 1] as const) {
        const face = faces[f];
        if (isSpace) x[f] += face.space;
        else {
          const advance = face.glyphs[known]![2];
          x[f] += face.kern[last + known] ?? 0;
          places[f].push(x[f] + advance / 2);
          x[f] += advance;
        }
      }
      if (!isSpace) {
        glyphs.push(this.#at.get(known) ?? 0);
        before.push(k);
      }
      last = isSpace ? "" : known;
    }
    own = { glyphs: Uint16Array.from(glyphs), loud: Float32Array.from(places[0]), quiet: Float32Array.from(places[1]), wide: x, many: letters.length, before: Float32Array.from(before) };
    if (this.#set.size > 6000) this.#set.clear();
    this.#set.set(text, own);
    return own;
  }
  measure(text: string, size: number, loud = this.loudness(size)): number {
    const { wide, many } = this.set(text);
    return (wide[1] + (wide[0] - wide[1]) * loud + (many - 1) * this.room(size)) * size;
  }
}
const plain = (letter: string) => letter.normalize("NFD").replace(/\p{M}/gu, "");

/** The letters as distances: two bytes for each point, how far it is from the edge and how much light lies around it. */
export async function loadInk(address: string, { wide, tall }: LettersFile): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  // They are numbers and no colors, so nothing may adjust them.
  const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const canvas = new OffscreenCanvas(wide, tall).getContext("2d");
  if (!canvas) throw new Error("No canvas");
  canvas.drawImage(image, 0, 0);
  image.close();
  const { data } = canvas.getImageData(0, 0, wide, tall);
  const ink = new Uint8Array(wide * tall * 2);
  for (let k = 0, o = 0; k < ink.length; k += 2, o += 4) {
    ink[k] = data[o]!;
    ink[k + 1] = data[o + 1]!;
  }
  return ink;
}
