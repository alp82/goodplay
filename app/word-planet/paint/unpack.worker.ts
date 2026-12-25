import { OTHER_MAP, readCovers } from "../../../core/planet/address.ts";
import { bring, Refused } from "../../planet/bring.ts";
import type { LettersFile } from "./letters.ts";
import { readInk } from "./read-ink.ts";

// Fetches and unpacks covers beside the page and hands over plain bytes, each with its smaller versions, so that the page only copies them.

export type Asked =
  /** Many small ones in one answer. `keys` are what each is called when it comes. */
  | { kind: "small"; keys: number[]; address: string; body: string; wide: number; tall: number }
  | { kind: "large"; key: number; address: string; wide: number; tall: number }
  /** The letters. They have an ear of their own, because nobody listens for covers yet. */
  | { kind: "ink"; file: LettersFile; pictures: Blob[]; tell: MessagePort };
/** One cover, or null when it didn't come. Small ones have 16 bits for each point, large ones 32. */
export interface Came {
  key: number;
  levels: (Uint16Array<ArrayBuffer> | Uint8Array<ArrayBuffer>)[] | null;
  /** The server numbers the games in another way by now. */
  isOther?: boolean;
}

const tell = (came: Came) => (postMessage as (message: unknown, moved: Transferable[]) => void)(came, came.levels?.map(({ buffer }) => buffer) ?? []);
const inks = new Map<number, OffscreenCanvasRenderingContext2D>();
function inkOf(wide: number, tall: number): OffscreenCanvasRenderingContext2D {
  let ink = inks.get(wide);
  if (!ink) {
    const made = new OffscreenCanvas(wide, tall).getContext("2d", { willReadFrequently: true });
    if (!made) throw new Error("No canvas");
    inks.set(wide, (ink = made));
    ink.imageSmoothingQuality = "high";
  }
  return ink;
}

/**
 * Firefox unpacks what `createImageBitmap` is given on the thread of the page, also when a worker asks.
 * An `ImageDecoder` works beside it, in every browser that has one, and those have it only over https or on the own computer.
 */
async function unpacked(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>, type: string): Promise<VideoFrame | ImageBitmap> {
  if (!("ImageDecoder" in self) || !(await ImageDecoder.isTypeSupported(type))) return await createImageBitmap(new Blob([bytes], { type }));
  const decoder = new ImageDecoder({ data: bytes, type });
  const { image } = await decoder.decode();
  decoder.close();
  return image;
}

/** It and its smaller versions, each half as large as the one before. */
function levelsOf(image: VideoFrame | ImageBitmap, wide: number, tall: number, many: number): Uint8ClampedArray<ArrayBuffer>[] {
  const levels = Array.from({ length: many }, (_, k) => {
    const [w, h] = [wide >> k, tall >> k];
    const ink = inkOf(w, h);
    ink.drawImage(image, 0, 0, w, h);
    return ink.getImageData(0, 0, w, h).data as Uint8ClampedArray<ArrayBuffer>;
  });
  image.close();
  return levels;
}

function packed(data: Uint8ClampedArray): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array(data.length / 4);
  for (let k = 0, o = 0; k < out.length; k += 1, o += 4) out[k] = ((data[o]! >> 3) << 11) | ((data[o + 1]! >> 2) << 5) | (data[o + 2]! >> 3);
  return out;
}

async function small({ keys, address, body, wide, tall }: Extract<Asked, { kind: "small" }>): Promise<void> {
  const response = await bring(address, { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch((error: unknown) => error);
  const isOther = response instanceof Refused && response.status === OTHER_MAP;
  const covers = response instanceof Response ? readCovers(await response.arrayBuffer()) : [];
  for (const [k, key] of keys.entries()) {
    const cover = covers[k];
    const image = cover?.length ? await unpacked(cover.slice(), "image/webp").catch(() => null) : null;
    tell({ key, levels: image && levelsOf(image, wide, tall, 3).map(packed), isOther });
  }
}

async function large({ key, address, wide, tall }: Extract<Asked, { kind: "large" }>): Promise<void> {
  const response = await bring(address).catch(() => null);
  const image = response ? await unpacked(await response.arrayBuffer(), response.headers.get("Content-Type") ?? "image/jpeg").catch(() => null) : null;
  tell({ key, levels: image && levelsOf(image, wide, tall, 2).map(({ buffer }) => new Uint8Array(buffer)) });
}

async function letters({ file, pictures, tell: port }: Extract<Asked, { kind: "ink" }>): Promise<void> {
  const own = await readInk(file, pictures).catch(() => null);
  port.postMessage(own, own ? [own.points.buffer, own.sums.buffer] : []);
}

onmessage = ({ data: asked }: MessageEvent<Asked>) => void (asked.kind === "small" ? small(asked) : asked.kind === "large" ? large(asked) : letters(asked));
