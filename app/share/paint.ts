import sharp from "sharp";

export const [W, H] = [1200, 630];
export type Rgb = [number, number, number];
export type Mask = Float32Array;

const LINEAR = Float32Array.from({ length: 256 }, (_, value) => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const SRGB = Float32Array.from({ length: 4097 }, (_, at) => { const c = (at / 4096) ** 2; return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); });
export const clamp = (value: number, from = 0, to = 1) => (value < from ? from : value > to ? to : value);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (from: number, to: number, value: number) => { const t = clamp((value - from) / (to - from)); return t * t * (3 - 2 * t); };
export const hex = (color: string): Rgb => [1, 3, 5].map((at) => LINEAR[parseInt(color.slice(at, at + 2), 16)]!) as Rgb;
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** What shapes and letters cover, from 0 to 1. */
export async function maskOf(inner: string, w = W, h = H): Promise<Mask> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg), { density: 72 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = new Float32Array(info.width * info.height);
  for (let at = 0; at < mask.length; at += 1) mask[at] = data[at * info.channels + 3]! / 255;
  return mask;
}

export class Canvas {
  readonly px = new Float32Array(W * H * 3);
  fill(paint: (x: number, y: number) => Rgb) {
    for (let y = 0, at = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, at += 3) { const c = paint(x, y); this.px[at] = c[0]; this.px[at + 1] = c[1]; this.px[at + 2] = c[2]; }
  }
  /** Something solid in front. */
  over(mask: Mask, paint: Rgb | ((x: number, y: number) => Rgb), by = 1) {
    for (let y = 0, i = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, i += 1) {
      const m = mask[i]! * by;
      if (m <= 0) continue;
      const c = typeof paint === "function" ? paint(x, y) : paint;
      const at = i * 3;
      this.px[at] = mix(this.px[at]!, c[0], m); this.px[at + 1] = mix(this.px[at + 1]!, c[1], m); this.px[at + 2] = mix(this.px[at + 2]!, c[2], m);
    }
  }
  /** Finished pixels. A grain of less than one step keeps dark light from showing its steps. */
  async jpeg(quality = 82): Promise<Buffer> {
    const bytes = Buffer.allocUnsafe(W * H * 3);
    let seed = 7;
    for (let at = 0; at < bytes.length; at += 1) {
      seed = (seed * 1664525 + 1013904223) | 0;
      const value = this.px[at]!;
      const soft = clamp(value);
      bytes[at] = Math.min(255, Math.max(0, SRGB[(Math.sqrt(soft) * 4096) | 0]! + (((seed >>> 16) & 255) / 255 - 0.5) * 1.1 + 0.5));
    }
    return sharp(bytes, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
  }
}

/** The shadow of the front cover. Three box blurs at quarter resolution. */
export function blur(mask: Float32Array): Float32Array {
  const [by, w, h] = [4, W / 4, Math.ceil(H / 4)];
  let small = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    small[(y >> 2) * w + (x >> 2)]! += mask[y * W + x]! / (y >= H - 2 ? 8 : 16);
  }
  for (let pass = 0; pass < 3; pass++) small = box(box(small, w, h, true), w, h, false);
  const big = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const sy = clamp((y + 0.5) / by - 0.5, 0, h - 1.001);
    const y0 = sy | 0;
    for (let x = 0; x < W; x++) {
      const sx = clamp((x + 0.5) / by - 0.5, 0, w - 1.001);
      const x0 = sx | 0;
      const at = y0 * w + x0;
      big[y * W + x] = mix(mix(small[at]!, small[at + 1]!, sx - x0), mix(small[at + w]!, small[at + w + 1]!, sx - x0), sy - y0);
    }
  }
  return big;
}

function box(from: Float32Array, w: number, h: number, across: boolean) {
  const to = new Float32Array(from.length);
  const [lines, length, step, next] = across ? [h, w, 1, w] : [w, h, w, 1];
  const r = 6;
  for (let line = 0; line < lines; line++) {
    const at = line * next;
    let sum = 0;
    for (let i = -r; i < length; i++) {
      sum += i + r < length ? from[at + (i + r) * step]! : 0;
      sum -= i > r ? from[at + (i - r - 1) * step]! : 0;
      if (i >= 0) to[at + i * step] = sum / (2 * r + 1);
    }
  }
  return to;
}
