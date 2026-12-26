import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as hb from "harfbuzzjs";

const folder = resolve("app/fonts");
const faces = ["mona-sans-latin.ttf", "mona-sans-latin-ext.ttf"].map((file) => {
  const face = new hb.Face(new hb.Blob(new Uint8Array(readFileSync(resolve(folder, file)))));
  return { face, has: new Set(face.collectUnicodes()) };
});
const fonts = new Map<string, hb.Font>();
function fontOf(at: number, weight: number, width: number) {
  const key = `${at} ${weight} ${width}`;
  let font = fonts.get(key);
  if (!font) {
    if (fonts.size > 120) fonts.clear();
    font = new hb.Font(faces[at]!.face);
    font.setVariations([new hb.Variation("wght", weight), new hb.Variation("wdth", width)]);
    fonts.set(key, font);
  }
  return font;
}
export interface Look { weight?: number; width?: number; tight?: number }
export interface Glyph { d: string; x: number; advance: number }
export interface Text { glyphs: Glyph[]; width: number }
/** Letters that our font doesn't have leave a gap, as Japanese ones do. `canSay` tells before. */
export const canSay = (text: string) => { const known = [...text].filter((letter) => faces.some(({ has }) => has.has((letter.codePointAt(0) ?? 0)))).length; return known / Math.max(1, [...text].length) > 0.9; };
const kept = new Map<string, Text>();
/** In sizes of one: the outline of a letter of 1 is one unit high. */
export function lettersOf(text: string, { weight = 800, width = 112, tight = -0.03 }: Look = {}): Text {
  const key = `${text} ${weight} ${width} ${tight}`;
  const known = kept.get(key);
  if (known) return known;
  const runs: { at: number; text: string }[] = [];
  for (const letter of text) {
    const at = Math.max(0, faces.findIndex(({ has }) => has.has((letter.codePointAt(0) ?? 0))));
    if (runs.at(-1)?.at === at) runs.at(-1)!.text += letter; else runs.push({ at, text: letter });
  }
  const glyphs: Glyph[] = [];
  let x = 0;
  for (const run of runs) {
    const font = fontOf(run.at, weight, width);
    const upem = faces[run.at]!.face.upem;
    const buffer = new hb.Buffer();
    buffer.addText(run.text);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    const [infos, positions] = [buffer.getGlyphInfos(), buffer.getGlyphPositions()];
    for (const [at, info] of infos.entries()) {
      const place = positions[at]!;
      glyphs.push({ d: scaled(font.glyphToPath(info.codepoint), 1 / upem, (place.xOffset ?? 0) / upem), x, advance: place.xAdvance / upem });
      x += place.xAdvance / upem + tight;
    }
  }
  const answer = { glyphs, width: x - tight };
  if (kept.size > 500) kept.clear();
  kept.set(key, answer);
  return answer;
}
const scaled = (d: string, by: number, dx: number) => {
  let isX = true;
  return d.replace(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g, (part) => {
    if (/^[A-Za-z]$/.test(part)) { isX = true; return part; }
    const value = Number(part) * by * (isX ? 1 : -1) + (isX ? dx : 0);
    isX = !isX;
    return `${value.toFixed(5)} `;
  });
};
/** One line of text as shapes for a mask. */
export function line(text: string, x: number, y: number, size: number, look: Look): string {
  const { glyphs } = lettersOf(text, look);
  return glyphs.map((glyph) => (glyph.d ? `<path transform="translate(${(x + glyph.x * size).toFixed(2)} ${y.toFixed(2)}) scale(${size})" d="${glyph.d}"/>` : "")).join("");
}
