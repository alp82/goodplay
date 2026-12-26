import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, statfs, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";

const DAY = 86_400_000;
const LIMIT = 1_000_000_000;
const RESERVE = 2_000_000_000;
const nameOf = (path: string) => createHash("sha256").update(path).digest("hex") + ".jpg";
const ignore = () => {};

/** A single writer. File names never contain a word, a game or anything from the request. */
export class Kept {
  readonly #folder: string;
  readonly #limit: number;
  readonly #files = new Map<string, { bytes: number; used: number }>();
  #bytes = 0;
  #scan?: Promise<void>;
  #again = 0;

  constructor(folder: string, limit = LIMIT) {
    this.#folder = folder;
    this.#limit = limit;
  }

  async get(path: string) {
    const name = nameOf(path);
    const file = join(this.#folder, name);
    try {
      const info = await stat(file);
      if (Date.now() - info.mtimeMs > DAY || info.size > 300_000) return null;
      const bytes = await readFile(file);
      if (bytes.readUInt16BE() !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return null;
      const entry = this.#files.get(name);
      if (entry) entry.used = Date.now();
      void utimes(file, new Date(), info.mtime).catch(ignore);
      return bytes;
    } catch {
      return null;
    }
  }

  #start() {
    this.#scan ??= this.#measure().catch(() => { this.#scan = undefined; });
    return this.#scan;
  }

  async #measure() {
    await mkdir(this.#folder, { recursive: true });
    const files = await readdir(this.#folder);
    this.#files.clear();
    this.#bytes = 0;
    for (let at = 0; at < files.length; at += 16) {
      await Promise.all(files.slice(at, at + 16).map(async (name) => {
        if (!/^[a-f0-9]{64}\.jpg$|^\.writing-[a-f0-9-]+$/.test(name)) return;
        const file = join(this.#folder, name);
        const info = await stat(file);
        if (Date.now() - info.mtimeMs > DAY) return rm(file);
        this.#files.set(name, { used: info.atimeMs, bytes: info.size });
        this.#bytes += info.size;
      }));
    }
    await this.#room(0);
    this.#again = Date.now() + DAY;
  }

  async #room(size: number) {
    const { bavail, bsize } = await statfs(this.#folder);
    const limit = Math.min(this.#limit, this.#bytes + bavail * bsize - RESERVE);
    if (this.#bytes + size <= limit) return;
    const oldest = [...this.#files].sort((a, b) => b[1].used - a[1].used);
    while (oldest.length && this.#bytes + size > limit * 0.9) {
      const [name, entry] = oldest.pop()!;
      await rm(join(this.#folder, name), { force: true });
      this.#bytes -= entry.bytes;
      this.#files.delete(name);
    }
    if (this.#bytes + size > limit) throw new Error("No room for pictures");
  }

  async put(path: string, bytes: Buffer) {
    if (Date.now() >= this.#again) this.#scan = undefined;
    await this.#start();
    if (!this.#scan) return;
    await mkdir(this.#folder, { recursive: true });
    await this.#room(bytes.length);
    const name = nameOf(path);
    const temp = join(this.#folder, `.writing-${randomUUID()}`);
    try {
      await writeFile(temp, bytes);
      await rename(temp, join(this.#folder, name));
      this.#bytes += bytes.length - (this.#files.get(name)?.bytes ?? 0);
      this.#files.set(name, { bytes: bytes.length, used: Date.now() });
    } catch (error) {
      await rm(temp, { force: true }).catch(ignore);
      throw error;
    }
  }
}
