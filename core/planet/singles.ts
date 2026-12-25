import { type FileHandle, open } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Tier } from "./grid.ts";
import type { PlacedCover, Shown } from "./work.ts";

const QUALITY = 62;

/**
 * The covers of a sheet one by one, in one file: where each begins, where the
 * last one ends, and then all of them. A large cover is made as small as the
 * others, because everything that was found is as large.
 */
export async function cutApart(sheet: Buffer, { width, height }: Tier, covers: PlacedCover[]): Promise<Buffer> {
  const { data, info } = await sharp(sheet).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const all: Buffer[] = [];
  for (const { column, row, isLarge } of covers) {
    const size = isLarge ? 2 : 1;
    const own = sharp(data, { raw: info }).extract({ left: column * width, top: row * height, width: width * size, height: height * size });
    all.push(await (isLarge ? sharp(await own.raw().toBuffer(), { raw: { width: width * 2, height: height * 2, channels: info.channels } }).resize(width, height) : own).webp({ quality: QUALITY, effort: 4 }).toBuffer());
  }
  const starts = Buffer.alloc((covers.length + 1) * 4);
  let at = starts.length;
  for (const [index, cover] of all.entries()) {
    starts.writeUInt32LE(at, index * 4);
    at += cover.length;
  }
  starts.writeUInt32LE(at, covers.length * 4);
  return Buffer.concat([starts, ...all]);
}

/** Where each cover begins and the last one ends. Null when the file isn't whole or has another number of covers, because then its numbers can be anything, also gigabytes. */
async function startsIn(file: FileHandle, covers: number): Promise<number[] | null> {
  const table = Buffer.alloc((covers + 1) * 4);
  await file.read(table, 0, table.length, 0);
  const starts = Array.from({ length: covers + 1 }, (_, place) => table.readUInt32LE(place * 4));
  const isWhole = starts[0] === table.length && starts.at(-1) === (await file.stat()).size && starts.every((at, place) => place === 0 || at > starts[place - 1]!);
  return isWhole ? starts : null;
}

/** Whether a file is there and has so many covers. */
export async function areWhole(name: string, covers: number): Promise<boolean> {
  const file = await open(name).catch(() => null);
  if (!file) return false;
  try {
    return (await startsIn(file, covers)) !== null;
  } finally {
    await file.close();
  }
}

/** Reads single covers of one planet, wherever they lie. */
export class Singles {
  readonly shown: Shown;
  readonly #folder: string;
  /** By tier, for each game the number of its sheet and its place on it. */
  readonly #where = new Map<number, Map<number, [sheet: number, place: number]>>();

  constructor(shown: Shown, folder: string) {
    [this.shown, this.#folder] = [shown, folder];
  }

  #whereIn(tier: number): Map<number, [sheet: number, place: number]> {
    let where = this.#where.get(tier);
    if (!where) this.#where.set(tier, (where = new Map(this.shown.sheets[tier]!.flatMap(({ covers }, sheet) => covers.map(({ index }, place) => [index, [sheet, place]] as const)))));
    return where;
  }

  /** In the order they were asked for, and null for each that isn't there. */
  async read(tier: number, who: number[]): Promise<(Buffer | null)[]> {
    const found: (Buffer | null)[] = who.map(() => null);
    const hanging = who.flatMap((index, at) => {
      const [sheet, place] = this.#whereIn(tier).get(index) ?? [];
      return sheet === undefined || place === undefined ? [] : [{ at, sheet, place }];
    });
    await Promise.all([...Map.groupBy(hanging, ({ sheet }) => sheet)].map(async ([sheet, wanted]) => {
      const { singles: name, covers } = this.shown.sheets[tier]![sheet]!;
      const file = name && (await open(join(this.#folder, name)).catch(() => null));
      if (!file) return;
      try {
        const starts = await startsIn(file, covers.length);
        if (!starts) return;
        for (const { at, place } of wanted) {
          const from = starts[place]!;
          const cover = Buffer.alloc(starts[place + 1]! - from);
          await file.read(cover, 0, cover.length, from);
          found[at] = cover;
        }
      } finally {
        await file.close();
      }
    }));
    return found;
  }
}
