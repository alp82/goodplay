import { type Ink, Letters, type LettersFile } from "./letters.ts";

/** Makes the letters out of their two pictures (`letters.mjs`). It takes a while, so a worker does it. */
export async function readInk(file: LettersFile, pictures: readonly Blob[]): Promise<Ink> {
  const parts = await Promise.all(pictures.map((picture) => greyOf(picture, file)));
  const points = new Uint8Array(file.wide * file.tall * 2);
  // The distance and the light take turns.
  for (const [part, grey] of parts.entries()) for (let k = part, from = 0; k < points.length; k += 2, from += 4) points[k] = grey[from] ?? 0;
  return { points, sums: sumsOf(new Letters(file), points) };
}

async function greyOf(picture: Blob, { wide, tall }: LettersFile): Promise<Uint8ClampedArray> {
  // They are numbers and no colors, so nothing may adjust them.
  const image = await createImageBitmap(picture, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const canvas = new OffscreenCanvas(wide, tall).getContext("2d", { willReadFrequently: true });
  if (!canvas) throw new Error("No canvas");
  canvas.drawImage(image, 0, 0);
  image.close();
  return canvas.getImageData(0, 0, wide, tall).data;
}

/** For each letter, at half its size, how much of its line is covered from its beginning on. */
function sumsOf({ file: { wide, tall, em, pad, up, down }, table, many }: Letters, points: Uint8Array): Float32Array<ArrayBuffer> {
  const [w, h] = [wide >> 1, tall >> 1];
  const sums = new Float32Array(w * h);
  for (let k = 0; k < many * 2; k += 1) {
    const [x, y, advance] = [table[k * 4]!, table[k * 4 + 1]!, table[k * 4 + 2]!];
    const half = (advance / 2 + pad) * em;
    const [from, to] = [Math.max(0, Math.floor((x - half) / 2)), Math.min(w, Math.ceil((x + half) / 2))];
    const [top, bottom] = [Math.max(0, Math.floor((y - (up + pad) * em) / 2)), Math.min(h, Math.floor((y + (down + pad) * em) / 2))];
    for (let j = top; j < bottom; j += 1) {
      let sum = 0;
      for (let i = from; i < to; i += 1) {
        const o = (j * 2 * wide + i * 2) * 2;
        const away = ((points[o]! + points[o + 2]! + points[o + wide * 2]! + points[o + wide * 2 + 2]!) / 1020 - 0.5) * 0.16;
        const on = Math.min(1, Math.max(0, away * (em / 2) + 0.5)) / (em / 2);
        sums[j * w + i] = sum + on / 2;
        sum += on;
      }
    }
  }
  return sums;
}
