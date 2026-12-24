import { randomUUID } from "node:crypto";
import type { Stats } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, statfs, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type Picture, pictureAddress, PICTURES, readPicture, SIZES } from "./address.ts";

const HOUR = 60 * 60_000;
/** Milliseconds. When somebody asked last only has to be known this well. */
const TO_THE = HOUR;
/** So many files are looked at together. More would keep the disk from everybody else. */
const TOGETHER = 32;
/** What is still being written. A name with a dot is never given to a browser. */
const COMING = ".coming";

/** A picture on our disk. */
export interface Kept extends Picture {
  bytes: number;
  /** When somebody asked for it last, and when IGDB had it last. Both in milliseconds. */
  askedAt: number;
  sureAt: number;
}

/**
 * The folder with the pictures. Its files have the names that their addresses
 * have, so the server can hand them out without asking anybody. The two times
 * of a file say what else there is to know: it was read last when somebody
 * asked for the picture, and written last when IGDB had it.
 */
export class Shelf {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  #fileOf = ({ size, id }: Picture) => join(this.#folder, pictureAddress(id, size).slice(PICTURES.length));

  async read(picture: Picture): Promise<Buffer | null> {
    const file = this.#fileOf(picture);
    try {
      const [bytes, stats] = await Promise.all([readFile(file), stat(file)]);
      noteAsked(file, stats);
      return bytes;
    } catch {
      return null;
    }
  }

  has(picture: Picture): Promise<boolean> {
    return stat(this.#fileOf(picture)).then(() => true, () => false);
  }

  /** Whoever looks at the same moment finds the whole picture or none. */
  async put(picture: Picture, bytes: Buffer): Promise<void> {
    const [file, coming] = [this.#fileOf(picture), join(this.#folder, COMING, randomUUID())];
    await Promise.all([mkdir(dirname(file), { recursive: true }), mkdir(dirname(coming), { recursive: true })]);
    try {
      await writeFile(coming, bytes);
      await rename(coming, file);
    } catch (error) {
      await rm(coming, { force: true });
      throw error;
    }
  }

  async drop(picture: Picture): Promise<void> {
    await rm(this.#fileOf(picture), { force: true });
  }

  /** IGDB has it today. */
  async confirm(picture: Picture): Promise<void> {
    const file = this.#fileOf(picture);
    const stats = await stat(file).catch(ignore);
    if (stats) await utimes(file, stats.atime, new Date()).catch(ignore);
  }

  async all(): Promise<Kept[]> {
    const pictures = (await Promise.all(SIZES.map(async (size) => (await namesIn(join(this.#folder, size))).map((file) => readPicture(size, file))))).flat().filter((one) => one !== null);
    return (await inParts(pictures, async (picture) => {
      const stats = await stat(this.#fileOf(picture)).catch(ignore);
      return stats ? { ...picture, bytes: stats.size, askedAt: stats.atimeMs, sureAt: stats.mtimeMs } : null;
    })).filter((one) => one !== null);
  }

  /** What a killed server had begun to write. */
  async clearComing(): Promise<void> {
    const folder = join(this.#folder, COMING);
    await inParts(await namesIn(folder), async (name) => {
      const file = join(folder, name);
      const stats = await stat(file).catch(ignore);
      if (stats && Date.now() - stats.mtimeMs > HOUR) await rm(file, { force: true });
    });
  }

  /** Bytes that are left on its disk. */
  async free(): Promise<number> {
    const { bavail, bsize } = await statfs(this.#folder).catch(() => ({ bavail: Infinity, bsize: 1 }));
    return bavail * bsize;
  }
}

/** Not every disk writes down by itself when a file was read. Nobody waits for this. */
export function noteAsked(file: string, { atimeMs, mtime }: Stats): void {
  if (Date.now() - atimeMs > TO_THE) utimes(file, new Date(), mtime).catch(ignore);
}

const namesIn = (folder: string): Promise<string[]> => readdir(folder).catch(() => []);
/** The file has gone meanwhile, and then there is nothing to do. */
const ignore = () => {};

async function inParts<One, Made>(all: One[], make: (one: One) => Promise<Made>): Promise<Made[]> {
  const made: Made[] = [];
  for (let at = 0; at < all.length; at += TOGETHER) made.push(...(await Promise.all(all.slice(at, at + TOGETHER).map(make))));
  return made;
}
